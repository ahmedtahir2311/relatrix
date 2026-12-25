// Real output of the API's data engine and SQL builders for a two-table shop
// (customers, orders), saved so the public pages need no API. To refresh it,
// run FakerEngine and buildSQL (apps/api/src/modules) with these seeds.

export interface Sample {
  seed: number;
  /** [name, city]; a customer's id is its position, from 1 */
  customers: Array<[name: string, city: string]>;
  /** [customer id, total]; an order's id is its position, from 1 */
  orders: Array<[customerId: number, total: number]>;
}

export const SAMPLES: Sample[] = [
  {
    seed: 7,
    customers: [["Janae Wolff", "Karachester"], ["Jonas Cole", "Doylemouth"], ["Hugo Jerde Sr.", "Nicolasstad"], ["Watson Stanton", "Caldwell"], ["Dr. Patsy Koelpin", "Bauchside"], ["Ricky Adams", "Lisahaven"], ["Patti Goodwin-Cummings DVM", "South Clemenschester"], ["Kaylee Kautzer", "New Dee"], ["Susanna Pacocha", "South Kendra"], ["Jazmin Kuvalis III", "Bergefort"], ["Woodrow Nienow", "West Araceliside"], ["Mr. Jayson Gerlach", "South Hill"]],
    orders: [[1, 753.52], [11, 598.26], [12, 115.71], [9, 370.87], [11, 327.29], [8, 329.05], [3, 968.42], [2, 298.01], [2, 777.86], [12, 530.21], [12, 358.22], [7, 92.58], [2, 161.2], [1, 948.43], [7, 118.63], [10, 938.14], [1, 999.21], [5, 539.06], [10, 609.39], [11, 869.06], [9, 97.78], [6, 505.05], [3, 664.59], [10, 195.77], [2, 211.99], [4, 892.98], [1, 792.98], [10, 8.79], [2, 342.87], [6, 657.43], [2, 838.8], [2, 546.24], [9, 28.27], [10, 734.74], [10, 237.84], [6, 160.82], [10, 698.9], [4, 235.76], [7, 399.45], [6, 274.54], [6, 275.88], [12, 179], [8, 281.29], [12, 342.46], [11, 360.69], [8, 500.99], [6, 712.33], [12, 541.96]],
  },
  {
    seed: 42,
    customers: [["Nikita Crist", "Port Alworth"], ["Jeannette Dooley", "Carolinaton"], ["Major Leannon", "Fort Schuylerstead"], ["Mr. Rashawn Yost", "Port Ottoton"], ["Bruce Rowe", "Keeblertown"], ["Cara Schowalter", "Santa Cruz"], ["Jaydon Fadel", "Fort Mathilde"], ["Sue Considine", "Denton"], ["Aliya Pagac", "Cassandrachester"], ["Delmer Treutel V", "West Sammie"], ["Maritza Fahey", "West Rupert"], ["Kale Dietrich", "North Tyrique"]],
    orders: [[5, 851.14], [3, 556.8], [9, 570.06], [8, 990.06], [7, 877.38], [9, 702.49], [4, 809.36], [11, 913.24], [7, 798.3], [9, 795.8], [5, 375.58], [7, 35.94], [7, 286.54], [1, 37.34], [5, 127.06], [10, 215.82], [2, 51.68], [7, 637.43], [12, 516.3], [10, 270.83], [1, 25.35], [11, 695.98], [3, 156.43], [7, 714.6], [4, 954.87], [7, 611.72], [3, 355.97], [1, 116.07], [1, 855.46], [6, 97.83], [6, 173.2], [5, 615.85], [1, 374.61], [7, 856.49], [2, 70.56], [1, 585.78], [7, 388.17], [6, 545.62], [5, 961.2], [3, 69.36], [1, 94.44], [1, 318.97], [1, 814.47], [2, 696.74], [11, 735.07], [4, 177.44], [10, 990.51], [5, 776.42]],
  },
  {
    seed: 2026,
    customers: [["Ms. Vivienne Kris V", "Grimesside"], ["Burdette Kovacek", "Pflugerville"], ["Colleen Osinski", "Birmingham"], ["Kellen Zieme", "Fort Kelsi"], ["Titus Cummings", "St. Clair Shores"], ["Emory Kemmer", "Metzport"], ["Mr. Augustine Torphy", "South Jairo"], ["Mrs. Rochelle Miller", "Charlotte"], ["Nicola Stokes", "Meridian"], ["Astrid Zemlak", "East Ryanberg"], ["Alisha Spencer", "Metzstad"], ["Clark Reynolds", "Conradfurt"]],
    orders: [[8, 340.05], [10, 71.45], [4, 194.66], [9, 845.7], [6, 812.14], [10, 598.23], [2, 871.41], [1, 331.38], [5, 460.4], [8, 410.07], [2, 515.68], [12, 23.21], [5, 231.57], [6, 958.6], [5, 312.99], [1, 151.51], [11, 820.2], [12, 301.19], [9, 2.46], [9, 881.1], [1, 866.63], [9, 702.21], [11, 564.06], [8, 92.09], [8, 170.32], [8, 849.01], [2, 53.7], [6, 771.49], [9, 431.81], [11, 654.95], [6, 801.85], [12, 237.21], [1, 660.76], [12, 586.6], [4, 148.37], [5, 54.13], [6, 408.28], [7, 471.52], [6, 827.22], [6, 16.14], [6, 388.24], [6, 353.09], [10, 589.79], [8, 50.06], [4, 824.13], [3, 422.91], [10, 836.44], [3, 319.46]],
  },
];

/** The first three customers with seed 42, in some of the languages the engine speaks. */
export const LANGUAGES: Array<{ lang: string; label: string; rows: Array<[name: string, city: string]> }> = [
  { lang: "ja", label: "Japanese", rows: [["吉川 結衣", "港一郎村"], ["堀田 敏子", "北井上村"], ["松浦 幸子", "足立町"]] },
  { lang: "ar", label: "Arabic", rows: [["نوف بن عبد السلام", "نابلس"], ["بلسم المدقي", "المفرق"], ["نيفر حاجب", "دوما"]] },
  { lang: "fr", label: "French", rows: [["Mme Hippolyte Charles", "Nanterre"], ["Aminte Gautier", "Rueil-Malmaison"], ["Mahaut Brun", "Angers"]] },
  { lang: "pl", label: "Polish", rows: [["Wiara Niedźwiecki", "Drobin"], ["Gertruda Kubacki", "Płoty"], ["Cezary Zając", "Szczekociny"]] },
  { lang: "ko", label: "Korean", rows: [["나지우", "인제군"], ["문유이", "광산군"], ["금은유", "양양군"]] },
  { lang: "es", label: "Spanish", rows: [["Teresa Narváez Burgos", "Gerona"], ["Iván Nieto Betancourt", "Estepona"], ["Rafael Ayala Pedroza", "Palencia"]] },
  { lang: "de", label: "German", rows: [["Melinda Dragu", "Bad Alessandroburg"], ["Judy Fink", "Charleenstadt"], ["Matthias Leibold", "Bad Taylerland"]] },
  { lang: "tr", label: "Turkish", rows: [["Buzaçtutuk Alkaya", "Amasya"], ["Ertan Akçay", "Hakkari"], ["Ayyıldız Kuday", "Balıkesir"]] },
  { lang: "zh-CN", label: "Chinese", rows: [["向绍辉", "包都市"], ["庞玉英", "成码市"], ["包紫林", "上门市"]] },
  { lang: "ru", label: "Russian", rows: [["Фёкла Морозова", "Волгоград"], ["Копылова Евдокия", "Осташков"], ["Чернов Вацлав Федосьевич", "Калуга"]] },
  { lang: "en-IN", label: "English (India)", rows: [["Vaijayanthi Mehrotra", "Guntur"], ["Charumati Jha", "Rajauri"], ["Aryan Trivedi DDS", "Malout"]] },
  { lang: "ur", label: "Urdu", rows: [["وردہ شریف بڑے", "بندرگاہ مسودٹاوْن"], ["عایشہ باجوڑی", "حمزہٹاوْن"], ["آمنہ حسین چہارم", "بندرگاہ عایشہٹاوْن"]] },
];

export const ORDERS_SQL = {
  postgresql: `CREATE TABLE IF NOT EXISTS "orders" (
  "id" SERIAL NOT NULL,
  "customer_id" INTEGER NOT NULL,
  "total" DECIMAL(10,2) NOT NULL,
  "placed_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "pk_orders" PRIMARY KEY ("id")
);`,
  mysql: `CREATE TABLE IF NOT EXISTS \`orders\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`customer_id\` INT NOT NULL,
  \`total\` DECIMAL(10,2) NOT NULL,
  \`placed_at\` DATETIME NOT NULL DEFAULT now(),
  CONSTRAINT \`pk_orders\` PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
} as const;
