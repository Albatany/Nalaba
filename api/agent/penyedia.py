"""Penyedia model: Gemini, lalu NVIDIA, lalu OpenRouter. Semua gagal pun agen tetap menghasilkan usulan dari kode."""

import logging
import os
import time
from collections.abc import Callable, Sequence
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage

log = logging.getLogger("nalaba")

BATAS_PANGGILAN = 5
BATAS_DETIK_PANGGILAN = 15
BATAS_DETIK_JALAN = 75


class SemuaGagal(Exception):
    """Tidak ada penyedia yang bisa menjawab, atau jatah panggilan dan waktunya sudah habis."""


def _gemini(model: str, kunci: str) -> Any:
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(
        model=model, google_api_key=kunci, temperature=0, timeout=BATAS_DETIK_PANGGILAN, max_retries=1
    )


def _setara_openai(alamat: str) -> Callable[[str, str], Any]:
    def buat(model: str, kunci: str) -> Any:
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            model=model, api_key=kunci, base_url=alamat, temperature=0, timeout=BATAS_DETIK_PANGGILAN, max_retries=0
        )

    return buat


# Nama, variabel kunci, variabel nama model, model bawaan. Ketiganya sudah diuji bisa memanggil alat.
PENYEDIA = [
    ("gemini", "GOOGLE_API_KEY", "MODEL_GEMINI", "gemini-3.5-flash-lite", _gemini),
    (
        "nvidia",
        "NVIDIA_API_KEY",
        "MODEL_NVIDIA",
        "nvidia/nemotron-3-ultra-550b-a55b",
        _setara_openai("https://integrate.api.nvidia.com/v1"),
    ),
    (
        "openrouter",
        "OPENROUTER_API_KEY",
        "MODEL_OPENROUTER",
        "nvidia/nemotron-3.5-super-vl:free",
        _setara_openai("https://openrouter.ai/api/v1"),
    ),
]


def penyedia_bawaan() -> list[tuple[str, Any]]:
    siap = []
    for nama, kunci, pilihan, bawaan, buat in PENYEDIA:
        if nilai := os.getenv(kunci):
            siap.append((nama, buat(os.getenv(pilihan) or bawaan, nilai)))
        else:
            log.warning("%s kosong, penyedia %s dilewati", kunci, nama)
    return siap


class Penyedia:
    """Jatah model untuk satu jalan agen. Percobaan yang gagal ikut dihitung."""

    def __init__(self, daftar: list[tuple[str, Any]]):
        self._antrean = list(daftar)
        self._sisa = BATAS_PANGGILAN
        self._batas = time.monotonic() + BATAS_DETIK_JALAN
        self.terakhir: str | None = None

    def panggil(self, pesan: Sequence[BaseMessage], alat: Sequence[type]) -> AIMessage:
        while self._antrean and self._sisa > 0 and time.monotonic() < self._batas:
            nama, model = self._antrean[0]
            self._sisa -= 1
            try:
                jawab = model.bind_tools(alat).invoke(pesan)
            except Exception as e:  # noqa: BLE001
                # Hanya jenis galatnya yang dicatat, pesannya bisa memuat potongan kunci.
                log.warning("Penyedia %s gagal: %s", nama, type(e).__name__)
                self._antrean.pop(0)
                continue
            self.terakhir = nama
            return jawab
        raise SemuaGagal
