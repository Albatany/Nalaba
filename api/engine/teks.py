"""Format angka gaya Indonesia untuk kalimat penjelasan."""


def rupiah(nilai: int) -> str:
    tanda = "-" if nilai < 0 else ""
    return f"{tanda}Rp{abs(nilai):,}".replace(",", ".")


def persen(bp: int) -> str:
    angka = f"{bp / 100:.2f}".rstrip("0").rstrip(".")
    return angka.replace(".", ",") + "%"
