const SINGKATAN = ["PGS", "UNS", "DPRD", "SMP", "SPBU"];

export const formatCctvName = (code) => 
    "CCTV " +
    code
        .split(" ")
        .map((w) => (SINGKATAN.includes(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
        .join(" ");