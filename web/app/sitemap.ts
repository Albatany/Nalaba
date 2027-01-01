import type { MetadataRoute } from "next";
import { ALAMAT } from "@/lib/situs";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/app", "/panduan"].map((jalur) => ({ url: ALAMAT + jalur }));
}
