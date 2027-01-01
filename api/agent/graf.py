"""Graf agen: pahami target, cari pelanggar, model memilih alat, simpan usulan, lalu berhenti menunggu penjual."""

import time
from dataclasses import dataclass, field
from typing import Literal, TypedDict

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command, interrupt

from agent import keputusan as gerbang
from agent.alat import ALAT_MODEL, PERINTAH, Meja, simpan_usulan
from agent.penyedia import Penyedia, SemuaGagal
from agent.target import pahami
from db import Koneksi
from db.toko import Sesi, baca_toko, simpan_batas
from db.usulan import selesaikan_run, simpan_batas_run, simpan_hasil
from engine.teks import persen
from schemas import Constraints, Langkah


class Keadaan(TypedDict, total=False):
    """Yang tersimpan di checkpoint sengaja hanya penunjuk. Data toko tetap di tabelnya sendiri."""

    run_id: str
    keputusan: list[dict]


@dataclass
class Konteks:
    conn: Koneksi
    sesi: Sesi
    penyedia: Penyedia | None = None
    tujuan: str = ""
    batas: Constraints | None = None
    meja: Meja | None = None
    pesan: list[BaseMessage] = field(default_factory=list)
    jejak: list[Langkah] = field(default_factory=list)
    # Saat model mulai memilih, supaya durasi langkah ikut menghitung waktu berpikirnya.
    mulai_model: float | None = None


Jalan = Runtime[Konteks]


def _catat(rt: Jalan, mulai: float, alat: str, masukan: str, hasil: str) -> None:
    langkah = Langkah(alat=alat, masukan=masukan, hasil=hasil, durasi_ms=round((time.perf_counter() - mulai) * 1000))
    rt.context.jejak.append(langkah)
    rt.stream_writer(langkah.model_dump())


def pahami_target(state: Keadaan, runtime: Jalan) -> Command[Literal["cari_pelanggar"]]:
    k, mulai = runtime.context, time.perf_counter()
    k.batas = k.batas or pahami(k.tujuan, k.sesi.batas, k.penyedia)
    simpan_batas(k.conn, k.sesi, k.batas)
    simpan_batas_run(k.conn, state["run_id"], k.batas)
    hasil = f"Margin minimal {persen(k.batas.target_margin_bp)}, harga naik maksimal {persen(k.batas.maks_naik_bp)}"
    _catat(runtime, mulai, "pahami_target", k.tujuan, hasil)
    return Command(goto="cari_pelanggar")


def cari_pelanggar(state: Keadaan, runtime: Jalan) -> Command[Literal["agen", "simpan"]]:
    k, mulai = runtime.context, time.perf_counter()
    toko = baca_toko(k.conn, k.sesi)
    k.meja = Meja(toko, k.batas)
    belum = sum(h.status == "belum_bisa_dihitung" for h in k.meja.hasil)
    lewat = f", {belum} dilewati karena datanya belum lengkap" if belum else ""
    _catat(runtime, mulai, "hitung_margin", f"{len(toko.produk)} produk", f"{len(toko.produk) - belum} dihitung{lewat}")

    mulai = time.perf_counter()
    sku = [p.sku for p, _ in k.meja.pelanggar.values()]
    lainnya = f", dan {len(sku) - 4} lainnya" if len(sku) > 4 else ""
    hasil = f"{len(sku)} produk: {', '.join(sku[:4])}{lainnya}" if sku else "Tidak ada"
    _catat(runtime, mulai, "cari_pelanggar", f"target {persen(k.batas.target_margin_bp)}", hasil)
    if not sku:
        return Command(goto="simpan")
    k.pesan = [SystemMessage(PERINTAH), HumanMessage(k.meja.perkenalan())]
    return Command(goto="agen")


def agen(state: Keadaan, runtime: Jalan) -> Command[Literal["alat", "simpan"]]:
    k = runtime.context
    k.mulai_model = time.perf_counter()
    # Pada jatah terakhir hanya ada alat simpan, supaya model sempat menulis alasannya. Sisanya dihitung kode.
    boleh = [simpan_usulan] if k.penyedia.jatah_terakhir else ALAT_MODEL
    try:
        jawab = k.penyedia.panggil(k.pesan, boleh)
    except SemuaGagal:
        return Command(goto="simpan")
    k.pesan.append(jawab)
    return Command(goto="alat" if jawab.tool_calls else "simpan")


def alat(state: Keadaan, runtime: Jalan) -> Command[Literal["agen", "simpan"]]:
    k = runtime.context
    for panggilan in k.pesan[-1].tool_calls:
        mulai = k.mulai_model or time.perf_counter()
        jawab, masukan, hasil = k.meja.jalankan(panggilan["name"], panggilan["args"])
        k.pesan.append(ToolMessage(jawab, tool_call_id=panggilan["id"], name=panggilan["name"]))
        if hasil:
            _catat(runtime, mulai, panggilan["name"], masukan, hasil)
            k.mulai_model = None
    return Command(goto="simpan" if k.meja.tersimpan else "agen")


def simpan(state: Keadaan, runtime: Jalan) -> Command[Literal["tunggu_keputusan", "__end__"]]:
    k = runtime.context
    mulai = k.mulai_model or time.perf_counter()
    usulan, tanpa = k.meja.susun()
    _catat(
        runtime,
        mulai,
        "simpan_usulan",
        f"{len(usulan)} usulan" + (f", {len(tanpa)} tidak bisa" if tanpa else ""),
        "Menunggu persetujuanmu" if usulan else "Tidak ada yang perlu disetujui",
    )
    simpan_hasil(
        k.conn,
        k.sesi.id,
        state["run_id"],
        usulan,
        tanpa,
        k.jejak,
        k.meja.ringkasan(len(usulan), len(tanpa)),
        k.penyedia.terakhir if k.meja.alasan else "templat",
    )
    return Command(goto="tunggu_keputusan" if usulan else END)


def tunggu_keputusan(state: Keadaan) -> dict:
    return {"keputusan": interrupt({"run_id": state["run_id"]})}


def terapkan(state: Keadaan, runtime: Jalan) -> Command[Literal["tunggu_keputusan", "__end__"]]:
    k = runtime.context
    for satu in state["keputusan"]:
        gerbang.jalankan(k.conn, k.sesi, satu)
    return Command(
        goto=END if selesaikan_run(k.conn, state["run_id"]) else "tunggu_keputusan", update={"keputusan": []}
    )


_bangun = StateGraph(Keadaan, context_schema=Konteks)
for simpul in (pahami_target, cari_pelanggar, agen, alat, simpan, tunggu_keputusan, terapkan):
    _bangun.add_node(simpul)
_bangun.add_edge(START, "pahami_target")
_bangun.add_edge("tunggu_keputusan", "terapkan")


def buat_graf(simpanan: BaseCheckpointSaver | None = None):
    return _bangun.compile(checkpointer=simpanan)
