// Real output of the engine (packages/engine), saved so that the public pages
// need no API: the four ready-made designs with 60 rows a table, seed 42, made
// for 27 December 2026, and a stretch of a live shop.

export interface ExampleTable {
  name: string;
  /** Its place in the drawing: column and row. */
  x: number;
  y: number;
  /** Some of its columns, and four rows from the middle. */
  columns: string[];
  rows: string[][];
}

export interface Example {
  tables: ExampleTable[];
  /** [child, parent] */
  links: Array<[string, string]>;
}

export const EXAMPLES: Record<"shop" | "saas" | "clinic" | "school", Example> = {
  shop: {
    tables: [
      {
        name: "customers", x: 0, y: 0, columns: ["id","full_name","city","created_at"],
        rows: [
          ["37","Nels Nader","Lake Haleigh","20 Jun, 03:36"],
          ["38","Roy Murazik","Earnestinefield","23 Jun, 20:55"],
          ["39","Nikita Crist","Lolaville","25 Jun, 00:20"],
          ["40","Skyla Altenwerth","Oberbrunnerstead","7 Jul, 10:02"],
        ],
      },
      {
        name: "products", x: 0, y: 1, columns: ["id","product_name","price","stock"],
        rows: [
          ["37","Oriental Aluminum Mouse","77.99","79"],
          ["38","Recycled Rubber Keyboard","998.35","43"],
          ["39","Oriental Rubber Bike","27.10","28"],
          ["40","Intelligent Concrete Towels","134.35","50"],
        ],
      },
      {
        name: "orders", x: 1, y: 0, columns: ["id","customer_id","status","total","placed_at"],
        rows: [
          ["37","15","delivered","392.61","11 Nov, 03:00"],
          ["38","50","delivered","198.80","13 Nov, 04:30"],
          ["39","55","delivered","1029.80","13 Nov, 11:44"],
          ["40","55","delivered","2044.61","17 Nov, 04:48"],
        ],
      },
      {
        name: "order_items", x: 2, y: 1, columns: ["order_id","product_id","quantity","unit_price","line_total"],
        rows: [
          ["37","16","2","176.19","352.38"],
          ["38","16","1","176.19","176.19"],
          ["39","9","1","927.10","927.10"],
          ["40","9","2","927.10","1854.20"],
        ],
      },
      {
        name: "payments", x: 2, y: 0, columns: ["id","order_id","amount","method","paid_at"],
        rows: [
          ["37","25","1024.80","card","7 Dec, 18:12"],
          ["38","48","3064.42","bank_transfer","9 Dec, 17:57"],
          ["39","17","1554.01","card","11 Dec, 16:30"],
          ["40","47","257.37","card","12 Dec, 10:42"],
        ],
      },
    ],
    links: [["orders","customers"],["order_items","orders"],["order_items","products"],["payments","orders"]],
  },
  saas: {
    tables: [
      {
        name: "workspaces", x: 0, y: 0, columns: ["id","company_name","created_at"],
        rows: [
          ["d006cf29…","Osinski LLC","4 Apr, 11:26"],
          ["881db1b8…","Strosin - Wyman","22 Apr, 21:34"],
          ["2f8f6487…","Muller, Christiansen and Dietrich","13 May, 02:08"],
          ["9b220ba7…","Kuhn, Bartell and Douglas","23 May, 14:49"],
        ],
      },
      {
        name: "members", x: 1, y: 0, columns: ["workspace_id","full_name","role","joined_at"],
        rows: [
          ["fa2a5a12…","Rubie Larkin","member","10 Sep, 22:45"],
          ["f16fdd42…","Pearl Brekke II","admin","19 Sep, 06:46"],
          ["69a05a8d…","Caesar Donnelly","owner","29 Sep, 18:33"],
          ["fc4f99bc…","Isobel Lakin","member","2 Oct, 05:12"],
        ],
      },
      {
        name: "plans", x: 0, y: 1, columns: ["id","code","price","seats"],
        rows: [
          ["37","enterprise","242.79","191"],
          ["38","enterprise","712.05","52"],
          ["39","team","593.95","197"],
          ["40","free","0.00","193"],
        ],
      },
      {
        name: "subscriptions", x: 1, y: 1, columns: ["id","workspace_id","plan_id","started_at"],
        rows: [
          ["a4997d47…","f16fdd42…","50","25 Oct, 12:27"],
          ["84a1a402…","fc4f99bc…","9","28 Oct, 23:56"],
          ["e8ad20e5…","f16fdd42…","30","29 Oct, 18:13"],
          ["7dc636d3…","28ebbb54…","56","29 Oct, 21:09"],
        ],
      },
      {
        name: "invoices", x: 2, y: 0, columns: ["id","subscription_id","total","issued_at","due_date"],
        rows: [
          ["f0727dfa…","475e556d…","729.19","5 Dec, 10:15","3 Feb 2027"],
          ["0b713199…","59d11d3a…","601.75","5 Dec, 15:36","4 Feb 2027"],
          ["57482f1e…","4ee3916b…","2109.75","5 Dec, 19:11","20 Dec 2026"],
          ["9ce90215…","a7a09c85…","1189.45","7 Dec, 08:00","23 Dec 2026"],
        ],
      },
      {
        name: "invoice_lines", x: 3, y: 0, columns: ["invoice_id","description","quantity","line_total"],
        rows: [
          ["f0727dfa…","Priority support","1","729.19"],
          ["0b713199…","Seats","1","601.75"],
          ["57482f1e…","API calls","3","2109.75"],
          ["9ce90215…","API calls","5","1189.45"],
        ],
      },
    ],
    links: [["members","workspaces"],["subscriptions","workspaces"],["subscriptions","plans"],["invoices","subscriptions"],["invoice_lines","invoices"]],
  },
  clinic: {
    tables: [
      {
        name: "patients", x: 0, y: 0, columns: ["id","full_name","birth_date","registered_at"],
        rows: [
          ["37","Gabe Gutkowski","5 Nov 1978","9 Apr, 19:09"],
          ["38","Miss Karianne Batz","22 Oct 1947","12 May, 18:47"],
          ["39","Ms. Pinkie Jerde-Hilpert","11 Jul 2004","31 May, 16:58"],
          ["40","Oswaldo Kris","12 Nov 1997","13 Jun, 14:50"],
        ],
      },
      {
        name: "doctors", x: 0, y: 1, columns: ["id","full_name","specialty"],
        rows: [
          ["37","Ona Gerlach","Cardiology"],
          ["38","Jewel Lind","General practice"],
          ["39","Gerald Lesch","Paediatrics"],
          ["40","Ms. Lorena Tillman","Dermatology"],
        ],
      },
      {
        name: "appointments", x: 1, y: 0, columns: ["id","patient_id","reason","started_at","ended_at"],
        rows: [
          ["37","41","Follow-up","13 Oct, 10:36","13 Oct, 11:39"],
          ["38","52","New symptoms","24 Oct, 22:37","24 Oct, 23:04"],
          ["39","45","Vaccination","26 Oct, 13:05","26 Oct, 13:24"],
          ["40","19","New symptoms","3 Nov, 07:37","3 Nov, 08:36"],
        ],
      },
      {
        name: "prescriptions", x: 2, y: 0, columns: ["appointment_id","medicine","dose","issued_at","expires_on"],
        rows: [
          ["35","Ibuprofen","Three times a day","27 Sep, 09:11","27 Oct 2026"],
          ["37","Ibuprofen","When needed","13 Oct, 11:28","12 Dec 2026"],
          ["41","Paracetamol","Twice a day","8 Nov, 23:28","8 Dec 2026"],
          ["43","Salbutamol","Three times a day","17 Nov, 06:43","16 Jan 2027"],
        ],
      },
    ],
    links: [["appointments","patients"],["appointments","doctors"],["prescriptions","appointments"]],
  },
  school: {
    tables: [
      {
        name: "teachers", x: 0, y: 0, columns: ["id","full_name","hired_at"],
        rows: [
          ["37","Loren Bogisich","5 Jun 2026"],
          ["38","Nannie Buckridge","6 Jun 2026"],
          ["39","Luciano Bradtke","19 Jun 2026"],
          ["40","Belle Medhurst","7 Jul 2026"],
        ],
      },
      {
        name: "students", x: 1, y: 1, columns: ["id","full_name","registered_at"],
        rows: [
          ["37","Breana Hackett","20 Jun 2026"],
          ["38","Dr. Merl Schultz","21 Jun 2026"],
          ["39","Domingo Kuphal","28 Jun 2026"],
          ["40","Heath Runolfsson","1 Jul 2026"],
        ],
      },
      {
        name: "courses", x: 1, y: 0, columns: ["id","teacher_id","subject","room"],
        rows: [
          ["37","37","Geography","B202"],
          ["38","38","Biology","A102"],
          ["39","39","Mathematics","B202"],
          ["40","40","Biology","A102"],
        ],
      },
      {
        name: "enrollments", x: 2, y: 0, columns: ["student_id","course_id","enrolled_at"],
        rows: [
          ["60","36","23 Dec, 14:18"],
          ["59","27","23 Dec, 14:32"],
          ["52","57","23 Dec, 14:54"],
          ["60","29","23 Dec, 19:02"],
        ],
      },
      {
        name: "grades", x: 2, y: 1, columns: ["student_id","course_id","score","graded_at"],
        rows: [
          ["57","28","4","2 Dec, 14:31"],
          ["57","48","5","3 Dec, 02:31"],
          ["57","20","3","3 Dec, 12:15"],
          ["10","33","4","3 Dec, 17:58"],
        ],
      },
    ],
    links: [["courses","teachers"],["enrollments","students"],["enrollments","courses"],["grades","students"],["grades","courses"]],
  },
};

/** A Friday in a live shop: minutes after 07:00, and what changed. */
export const LIVE: Array<[minute: number, text: string]> = [
  [46,"New payments 12"],
  [55,"orders 21: shipped"],
  [82,"New customers 27"],
  [123,"orders 19: delivered"],
  [123,"New orders 32"],
  [146,"New customers 28"],
  [151,"New orders 33"],
  [158,"New orders 34"],
  [193,"New customers 29"],
  [197,"New customers 30"],
  [277,"New orders 35"],
  [305,"New orders 36"],
  [308,"New orders 37"],
  [341,"orders 6: shipped"],
  [341,"New payments 13"],
  [349,"New payments 14"],
  [365,"New payments 15"],
  [376,"New orders 38"],
  [378,"New orders 39"],
  [380,"New orders 40"],
  [388,"orders 31: shipped"],
  [391,"New orders 41"],
  [406,"orders 25: shipped"],
  [408,"New orders 42"],
  [419,"New payments 16"],
  [476,"New payments 17"],
  [477,"orders 10: shipped"],
  [477,"New orders 43"],
  [477,"New payments 18"],
  [480,"orders 7: shipped"],
  [481,"New customers 31"],
  [481,"orders 26: shipped"],
  [483,"New payments 19"],
  [517,"orders 5: shipped"],
  [534,"New orders 44"],
  [562,"New orders 45"],
  [568,"orders 8: delivered"],
  [583,"New payments 20"],
  [631,"New payments 21"],
  [636,"New payments 22"],
  [641,"New orders 46"],
  [652,"New customers 32"],
  [661,"New payments 23"],
  [674,"orders 11: delivered"],
  [677,"New payments 24"],
  [727,"orders 35: shipped"],
  [727,"New orders 47"],
  [729,"orders 14: shipped"],
];
