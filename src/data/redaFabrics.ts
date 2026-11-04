export interface RedaFabricItem {
  code: string;
  book: string;
  description: string;
  dyeing: string;
  weightGm?: number;
  composition: string;
  fineness: string;
  heightCm: number;
  cutlengthUSD: number;
  twentyMUSD?: number;
  fiftyMUSD?: number;
}

export const REDA_BOOKS = [
  "110's Suits",
  "130's Suits",
  "Ceremony Selection",
  "Hopsack & Knit Effect",
  "150's Suits",
  "Cashmere & 150's Flannel",
  "Milano Jacket - Vol.II",
  "Wool Silk Linen Jacket",
  "Flannel Jackets & Suits",
  "Merino Shirt & Jersey",
  "TACET"
] as const;

export type RedaBookName = typeof REDA_BOOKS[number];

export const REDA_FABRICS: RedaFabricItem[] = [
  // 110's Suits
  {
    book: "110's Suits",
    code: "50.1640",
    description: "Solid 3 harness",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "110's Suits",
    code: "50.7164",
    description: "Solid 3 harness stretch",
    dyeing: "Yarn dyed",
    weightGm: 270,
    composition: "99%WV 1%EA",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "110's Suits",
    code: "50.D0364",
    description: "Piece dyed 3 harness",
    dyeing: "Piece dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "110's Suits",
    code: "50.146",
    description: "Fancy 3 harness",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "110's Suits",
    code: "50.145",
    description: "Fancy 3 harness",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },

  // 130's Suits
  {
    book: "130's Suits",
    code: "50.188",
    description: "Fancy 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 56.4
  },
  {
    book: "130's Suits",
    code: "50.1660",
    description: "Solid 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "100%WV",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 56.4
  },

  // Ceremony Selection
  {
    book: "Ceremony Selection",
    code: "50.23",
    description: "Ceremony / Glamour gabardine",
    dyeing: "Yarn dyed",
    weightGm: 275,
    composition: "100%WV",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 56.4
  },
  {
    book: "Ceremony Selection",
    code: "50.99",
    description: "Glamour wool-lyocell",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "60%WV 40%LY",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "Ceremony Selection",
    code: "50.718",
    description: "Glamour twill stretch",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "99%WV 1%EA",
    fineness: "Super 110's",
    heightCm: 148,
    cutlengthUSD: 72,
    twentyMUSD: 44.4,
    fiftyMUSD: 44.4
  },
  {
    book: "Ceremony Selection",
    code: "50.7169",
    description: "Glamour faille",
    dyeing: "Yarn dyed",
    weightGm: 310,
    composition: "99%WV 1%EA",
    fineness: "Super 120's",
    heightCm: 148,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 56.4
  },

  // Hopsack & Knit Effect
  {
    book: "Hopsack & Knit Effect",
    code: "50.6638",
    description: "Hopsack blazer",
    dyeing: "Yarn dyed",
    weightGm: 290,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 83,
    twentyMUSD: 51.4,
    fiftyMUSD: 43.2
  },
  {
    book: "Hopsack & Knit Effect",
    code: "50.7163",
    description: "Hopsack suit stretch",
    dyeing: "Yarn dyed",
    weightGm: 275,
    composition: "99%WV 1%EA",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 83,
    twentyMUSD: 51.4,
    fiftyMUSD: 48.6
  },
  {
    book: "Hopsack & Knit Effect",
    code: "50.305",
    description: "Knit effect jacket",
    dyeing: "Yarn dyed",
    weightGm: 395,
    composition: "99%WV 1%EA",
    fineness: "20 micron",
    heightCm: 150,
    cutlengthUSD: 99,
    twentyMUSD: 61.4,
    fiftyMUSD: 52.7
  },
  {
    book: "Hopsack & Knit Effect",
    code: "50.3051",
    description: "Micro knit effect",
    dyeing: "Yarn dyed",
    weightGm: 395,
    composition: "99%WV 1%EA",
    fineness: "20 micron",
    heightCm: 150,
    cutlengthUSD: 99,
    twentyMUSD: 61.4,
    fiftyMUSD: 50.1
  },
  {
    book: "Hopsack & Knit Effect",
    code: "50.3052",
    description: "Micro knit effect",
    dyeing: "Yarn dyed",
    weightGm: 410,
    composition: "99%WV 1%EA",
    fineness: "20 micron",
    heightCm: 150,
    cutlengthUSD: 99,
    twentyMUSD: 61.4,
    fiftyMUSD: 50.1
  },

  // 150's Suits
  {
    book: "150's Suits",
    code: "50.150",
    description: "Fancy 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 245,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 70.0
  },
  {
    book: "150's Suits",
    code: "50.1523",
    description: "Solid 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 245,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 63.7
  },
  {
    book: "150's Suits",
    code: "50.1587",
    description: "Sharkskin 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 245,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 63.7
  },
  {
    book: "150's Suits",
    code: "50.1588",
    description: "Texture 4 harness",
    dyeing: "Yarn dyed",
    weightGm: 245,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 64.2
  },
  {
    book: "150's Suits",
    code: "50.5523",
    description: "4 harness wool & cashmere",
    dyeing: "Yarn dyed",
    weightGm: 245,
    composition: "90%WV 10%WS",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 156,
    twentyMUSD: 96.7,
    fiftyMUSD: 78.8
  },

  // Cashmere & 150's Flannel
  {
    book: "Cashmere & 150's Flannel",
    code: "50.152",
    description: "Fancy light flannel",
    dyeing: "Yarn dyed",
    weightGm: 240,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 67.1
  },
  {
    book: "Cashmere & 150's Flannel",
    code: "50.5200",
    description: "Solid light flannel",
    dyeing: "Yarn dyed",
    weightGm: 240,
    composition: "100%WV",
    fineness: "Super 150's",
    heightCm: 150,
    cutlengthUSD: 132,
    twentyMUSD: 81.6,
    fiftyMUSD: 63.1
  },
  {
    book: "Cashmere & 150's Flannel",
    code: "50.4040",
    description: "Blazer wool & cashmere",
    dyeing: "Yarn dyed",
    weightGm: 335,
    composition: "97%WV 3%WS",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 107,
    twentyMUSD: 66.5,
    fiftyMUSD: 58.7
  },
  {
    book: "Cashmere & 150's Flannel",
    code: "50.196",
    description: "Double twisted wool & cashmere",
    dyeing: "Yarn dyed",
    weightGm: 290,
    composition: "80%WV 20%WS",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 215,
    twentyMUSD: 132.9,
    fiftyMUSD: 99.9
  },
  {
    book: "Cashmere & 150's Flannel",
    code: "50.9670",
    description: "Sport jacket wool & cashmere",
    dyeing: "Yarn dyed",
    weightGm: 310,
    composition: "80%WV 20%WS",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 215,
    twentyMUSD: 132.9,
    fiftyMUSD: 102.1
  },

  // Milano Jacket - Vol.II
  {
    book: "Milano Jacket - Vol.II",
    code: "50.74",
    description: "Milano jacket",
    dyeing: "Yarn dyed",
    weightGm: 240,
    composition: "100%WV",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 112,
    twentyMUSD: 69.6,
    fiftyMUSD: 54.9
  },

  // Wool Silk Linen Jacket
  {
    book: "Wool Silk Linen Jacket",
    code: "50.D0126",
    description: "Linen & wool jacket",
    dyeing: "Overdyed",
    weightGm: 260,
    composition: "58%LI 42%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 50.5
  },
  {
    book: "Wool Silk Linen Jacket",
    code: "50.D0176",
    description: "Linen & wool jacket",
    dyeing: "Overdyed",
    weightGm: 260,
    composition: "58%LI 42%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 91,
    twentyMUSD: 56.4,
    fiftyMUSD: 50.5
  },
  {
    book: "Wool Silk Linen Jacket",
    code: "50.86",
    description: "Fancy twill jacket wool & silk & linen",
    dyeing: "Yarn dyed",
    weightGm: 260,
    composition: "75%WO 17%SE 8%LI",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 138,
    twentyMUSD: 85.6,
    fiftyMUSD: 68.6
  },
  {
    book: "Wool Silk Linen Jacket",
    code: "50.163",
    description: "Fancy jacket wool & silk & linen",
    dyeing: "Yarn dyed",
    weightGm: 250,
    composition: "61%WV 31%SE 8%LI",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 174,
    twentyMUSD: 107.7,
    fiftyMUSD: 86.9
  },
  {
    book: "Wool Silk Linen Jacket",
    code: "50.6364",
    description: "Solid jacket wool & silk & linen",
    dyeing: "Yarn dyed",
    weightGm: 250,
    composition: "61%WV 31%SE 8%LI",
    fineness: "Super 130's",
    heightCm: 150,
    cutlengthUSD: 174,
    twentyMUSD: 107.7,
    fiftyMUSD: 83.7
  },

  // Flannel Jackets & Suits
  {
    book: "Flannel Jackets & Suits",
    code: "50.1068",
    description: "Natural comfort flannel",
    dyeing: "Yarn dyed",
    weightGm: 265,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 48.4,
    fiftyMUSD: 45.5
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.48",
    description: "Timeless winter jacket",
    dyeing: "Yarn dyed",
    weightGm: 280,
    composition: "100%WV",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 99,
    twentyMUSD: 61.4,
    fiftyMUSD: 53.6
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.817",
    description: "Fancy sportcoat wool & silk",
    dyeing: "Yarn dyed",
    weightGm: 345,
    composition: "91%WV 9%SE",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 63.7
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.4817",
    description: "Fancy blazer wool & silk",
    dyeing: "Yarn dyed",
    weightGm: 355,
    composition: "91%WV 9%SE",
    fineness: "Super 110's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 60.6
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.D0882",
    description: "Overdyed stretch Panama",
    dyeing: "Overdied",
    weightGm: 310,
    composition: "95%WV 4%LI 1%EA",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 68.6
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.D0884",
    description: "Overdyed stretch Panama",
    dyeing: "Overdied",
    weightGm: 310,
    composition: "94%WV 5%LI 1%EA",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 68.6
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.D0888",
    description: "Overdyed stretch Panama",
    dyeing: "Overdied",
    weightGm: 310,
    composition: "94%WV 5%LI 1%EA",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 68.6
  },
  {
    book: "Flannel Jackets & Suits",
    code: "50.D0890",
    description: "Overdyed stretch Panama",
    dyeing: "Overdied",
    weightGm: 310,
    composition: "95%WV 4%LI 1%EA",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 127,
    twentyMUSD: 78.7,
    fiftyMUSD: 68.6
  },

  // Merino Shirt & Jersey
  {
    book: "Merino Shirt & Jersey",
    code: "50.175",
    description: "Fancy merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 200,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 46.8
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.7500",
    description: "Solid merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 200,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 43.1
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.7509",
    description: "Light blue wool shirt",
    dyeing: "Yarn dyed",
    weightGm: 200,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 47.5
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.5500",
    description: "Royal merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 230,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 49.6
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.7514",
    description: "Wool shirt micro oxford",
    dyeing: "Yarn dyed",
    weightGm: 200,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 47.5
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.275",
    description: "Fancy merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 200,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 49.9
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.7206",
    description: "Optical white merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 240,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 60.1
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.5503",
    description: "Royal merino shirt",
    dyeing: "Yarn dyed",
    weightGm: 230,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 56.9
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.D0951",
    description: "Wool shirt piece dyed",
    dyeing: "Piece dyed",
    weightGm: 210,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 52.8
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.6023",
    description: "Roma knitwear suit",
    dyeing: "Yarn dyed",
    weightGm: 285,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 125,
    cutlengthUSD: 99,
    twentyMUSD: 81.3,
    fiftyMUSD: 55.6
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.D0622",
    description: "Roma knitwear suit",
    dyeing: "Piece dyed",
    weightGm: 280,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 125,
    cutlengthUSD: 99,
    twentyMUSD: 81.3,
    fiftyMUSD: 59.6
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.D0623",
    description: "Roma knitwear suit",
    dyeing: "Piece dyed",
    weightGm: 280,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 125,
    cutlengthUSD: 99,
    twentyMUSD: 81.3,
    fiftyMUSD: 57.4
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.D0371",
    description: "Solid knitwear shirt",
    dyeing: "Piece dyed",
    weightGm: 195,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 162,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 50.7
  },
  {
    book: "Merino Shirt & Jersey",
    code: "50.D0372",
    description: "Solid knitwear shirt",
    dyeing: "Piece dyed",
    weightGm: 195,
    composition: "100%WV",
    fineness: "Super 120's",
    heightCm: 162,
    cutlengthUSD: 78,
    twentyMUSD: 64.0,
    fiftyMUSD: 55.6
  },

  // TACET
  {
    book: "TACET",
    code: "50.D0979",
    description: "Wool-Silk-Cashmere suit",
    dyeing: "Piece dyed",
    weightGm: 290,
    composition: "75%WV 15%SE 10%WS",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 174,
    twentyMUSD: 107.7,
    fiftyMUSD: 82.1
  },
  {
    book: "TACET",
    code: "50.D0459",
    description: "Wool-Silk-Cashmere suit",
    dyeing: "Piece dyed",
    weightGm: 290,
    composition: "75%WV 15%SE 10%WS",
    fineness: "Super 120's",
    heightCm: 150,
    cutlengthUSD: 174,
    twentyMUSD: 107.7,
    fiftyMUSD: 82.1
  }
];

export const findRedaFabric = (book?: string, code?: string): RedaFabricItem | undefined => {
  if (!code && !book) return undefined;
  const cleanCode = (code || '').trim().toLowerCase();
  const cleanBook = (book || '').trim().toLowerCase();

  return REDA_FABRICS.find(f => {
    const codeMatch = cleanCode ? f.code.toLowerCase() === cleanCode : true;
    const bookMatch = cleanBook ? f.book.toLowerCase() === cleanBook : true;
    return codeMatch && bookMatch;
  }) || REDA_FABRICS.find(f => cleanCode && f.code.toLowerCase() === cleanCode);
};

export const getFabricsForBook = (book: string): RedaFabricItem[] => {
  return REDA_FABRICS.filter(f => f.book === book);
};

export const getDefaultTailoringMeters = (garmentDesc: string): number => {
  const upper = (garmentDesc || '').toUpperCase();
  if (upper.includes('CHALECO') && !upper.includes('SMOKING') && !upper.includes('AMBO') && !upper.includes('TRAJE')) {
    return 0.9;
  }
  if (upper.includes('PANTALON') || upper.includes('PANTALÓN')) {
    return 1.5;
  }
  if (upper.includes('SOBRETODO')) {
    return 2.8;
  }
  if (upper.includes('SACO')) {
    return 2.2;
  }
  if (upper.includes('SMOKING') && (upper.includes('CHALECO') || upper.includes('C/CHALECO') || upper.includes('C/ CHALECO'))) {
    return 4.0;
  }
  if (upper.includes('AMBO') || upper.includes('TRAJE') || upper.includes('SMOKING')) {
    return 3.5;
  }
  // Default general para sastreria
  return 3.5;
};
