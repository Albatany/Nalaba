"use client";

import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { persen } from "@/lib/format";
import type { MarginResult, ProductRow } from "@/lib/tipe";

const LEBAR = 500; // 5 poin persen per batang
const BATANG_BAWAH = 4;
const BATANG_ATAS = 4;

type Ember = { label: string; jumlah: number; nama: string[]; bawah: boolean };

/** Batas embernya dihitung mundur dan maju dari target, jadi garis target selalu tepat di antara dua batang. */
function kelompokkan(produk: ProductRow[], margin: MarginResult[], target: number): Ember[] {
  const ember = Array.from({ length: BATANG_BAWAH + BATANG_ATAS }, (_, i): Ember => {
    const mulai = target + (i - BATANG_BAWAH) * LEBAR;
    const label =
      i === 0
        ? `< ${persen(mulai + LEBAR)}`
        : i === BATANG_BAWAH + BATANG_ATAS - 1
          ? `> ${persen(mulai)}`
          : `${persen(mulai).slice(0, -1)} - ${persen(mulai + LEBAR)}`;
    return { label, jumlah: 0, nama: [], bawah: i < BATANG_BAWAH };
  });
  margin.forEach((m, i) => {
    if (m.margin_bp === null) return;
    // Status dari mesin hitung yang menentukan sisi garis, karena ia membandingkan secara eksak.
    const bawah = m.status === "di_bawah_target";
    const jarak = Math.floor((m.margin_bp - target) / LEBAR);
    const ke = bawah
      ? Math.max(0, Math.min(BATANG_BAWAH - 1, BATANG_BAWAH + jarak))
      : Math.min(ember.length - 1, Math.max(BATANG_BAWAH, BATANG_BAWAH + jarak));
    ember[ke].jumlah++;
    ember[ke].nama.push(produk[i].nama);
  });
  return ember;
}

type IsiTooltip = { active?: boolean; payload?: readonly { payload?: Ember }[] };

function Keterangan({ active, payload }: IsiTooltip) {
  const e = payload?.[0]?.payload;
  if (!active || !e) return null;
  return (
    <div className="max-w-64 rounded-kendali bg-ink px-4 py-3 text-sm text-paper shadow-angkat">
      <p className="font-bold">
        {e.jumlah} produk, margin {e.label}
      </p>
      <p>
        {e.nama.slice(0, 4).join(", ")}
        {e.nama.length > 4 && `, dan ${e.nama.length - 4} lainnya`}
      </p>
    </div>
  );
}

export default function SebaranMargin({
  produk,
  margin,
  targetBp,
}: {
  produk: ProductRow[];
  margin: MarginResult[];
  targetBp: number;
}) {
  const data = kelompokkan(produk, margin, targetBp);
  const ringkas = data
    .filter((e) => e.jumlah)
    .map((e) => `${e.jumlah} produk pada ${e.label}`)
    .join(", ");
  return (
    <figure className="flex h-full flex-col">
      <figcaption className="font-bold">Sebaran margin</figcaption>
      <div role="img" aria-label={`Sebaran margin: ${ringkas}. Target ${persen(targetBp)}.`} className="relative mt-2 min-h-60 flex-1 text-sm">
        <div className="absolute inset-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 560, height: 240 }}>
          <BarChart data={data} margin={{ top: 28, right: 4, bottom: 0, left: 4 }} barCategoryGap={4} accessibilityLayer={false}>
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: "var(--garis)" }}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              interval="preserveStartEnd"
              minTickGap={6}
            />
            <YAxis hide allowDecimals={false} domain={[0, "dataMax + 0.4"]} />
            <Tooltip cursor={{ fill: "var(--cream)" }} content={Keterangan} isAnimationActive={false} />
            <Bar dataKey="jumlah" radius={[6, 6, 0, 0]} animationDuration={420} animationEasing="ease-out">
              {data.map((e) => (
                <Cell key={e.label} fill={e.bawah ? "var(--sakura)" : "var(--sehat)"} />
              ))}
              <LabelList
                dataKey="jumlah"
                position="top"
                formatter={(n) => (n ? String(n) : "")}
                style={{ fill: "var(--ink)", fontWeight: 700, fontSize: 15 }}
              />
            </Bar>
            <ReferenceLine
              x={data[BATANG_BAWAH].label}
              position="start"
              stroke="var(--ink)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `Target ${persen(targetBp)}`, position: "top", fill: "var(--ink)", fontSize: 13, dy: -6 }}
            />
          </BarChart>
        </ResponsiveContainer>
        </div>
      </div>
    </figure>
  );
}
