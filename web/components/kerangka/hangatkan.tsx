"use client";

import { useEffect } from "react";

/** Membangunkan API dan database saat pengunjung masih membaca, supaya tombol pertama langsung terasa cepat. */
export function Hangatkan() {
  useEffect(() => {
    const id = setTimeout(() => void fetch("/api/health", { priority: "low" }).catch(() => {}), 1500);
    return () => clearTimeout(id);
  }, []);
  return null;
}
