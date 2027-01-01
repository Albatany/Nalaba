import { animate } from "motion/mini";

type Kendali = ReturnType<typeof animate>;

/**
 * Jam demo yang bisa dijeda. Semua penantian dan gerak pointer lewat sini, jadi demo berhenti tepat di tempatnya
 * saat dijeda, tidak terlihat, atau tabnya tidak aktif.
 */
export class Pemutar {
  private jalan = false;
  private penunggu: (() => void)[] = [];
  private gerak: Kendali | null = null;

  constructor(private readonly batal: AbortSignal) {}

  setel(jalan: boolean) {
    if (this.jalan === jalan) return;
    this.jalan = jalan;
    if (jalan) this.gerak?.play();
    else this.gerak?.pause();
    this.penunggu.splice(0).forEach((lanjut) => lanjut());
  }

  private berubah = () => new Promise<void>((lanjut) => this.penunggu.push(lanjut));

  private async siap() {
    while (!this.jalan) {
      this.batal.throwIfAborted();
      await this.berubah();
    }
    this.batal.throwIfAborted();
  }

  async tunggu(ms: number) {
    for (let sisa = ms; sisa > 0; ) {
      await this.siap();
      const mulai = performance.now();
      let jam: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([new Promise<void>((lanjut) => (jam = setTimeout(lanjut, sisa))), this.berubah()]);
      clearTimeout(jam);
      sisa -= performance.now() - mulai;
    }
    await this.siap();
  }

  async gerakkan(...args: Parameters<typeof animate>) {
    await this.siap();
    this.gerak = animate(...args);
    await this.gerak.finished;
    this.gerak = null;
    await this.siap();
  }

  /** Bangunkan semua penantian supaya mereka melihat bahwa demo sudah dibatalkan. */
  bubar() {
    this.gerak?.stop();
    this.penunggu.splice(0).forEach((lanjut) => lanjut());
  }
}
