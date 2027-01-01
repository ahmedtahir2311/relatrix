/**
 * The app's words, explained to someone who has never made a database. One or
 * two sentences each: what it is, then why they would care.
 */
export const GLOSSARY = {
  schema: { term: "Schema", text: "The plan of a database: which tables it has, what each one stores, and how they connect. Think of a workbook with its sheets and column titles, before any rows are filled in." },
  generation: { term: "Generation", text: "One run that fills your tables with made-up but realistic rows, so you can try an app without using real people’s data." },
  lab: { term: "The Lab", text: "A safe place to try things on a copy. It shows what a change or a search would do with a lot of data, before your users find out." },
  connection: { term: "Connection", text: "The saved address and login of a database, so that Relatrix can fill it, update it or ask it questions. The password is stored encrypted." },
  sqlEditor: { term: "SQL editor", text: "SQL is the language databases understand. What you run here runs on the real database: SELECT only reads, but UPDATE and DELETE change it." },
  integrations: { term: "Integrations", text: "Other services that Relatrix can use for you. Everything here is optional, and you can disconnect it at any time." },
  job: { term: "Job", text: "One run of the data generator. It keeps going in the background, so you can leave the page." },
  exportFormats: { term: "Export formats", text: "How the rows reach you: a file to load into a database (SQL), into a spreadsheet (CSV) or into code (JSON), or written straight into your database." },

  sqlTool: { term: "SQL", text: "Change the design by typing SQL commands instead of clicking." },
  suggest: { term: "Suggest", text: "An AI service looks at the design and says what is missing. You choose what to add." },
  versions: { term: "Versions", text: "Saved copies of the design. Compare with one, or go back to it." },
  proposals: { term: "Proposals", text: "Changes that a coding assistant would like to make to this design. Nothing changes until you accept one." },
  validate: { term: "Validate", text: "Checks the design for mistakes, like a table without a key." },
  exportTool: { term: "Export", text: "Get the design as model files for your framework, or as a diagram in text that GitHub can draw." },
  labTool: { term: "Test in the Lab", text: "Try this design on a copy with lots of data." },
  migrate: { term: "Migrate", text: "Create these tables in a real database, or bring one up to date." },
  generate: { term: "Generate", text: "Fill the tables with realistic sample data." },

  columnType: { term: "Type", text: "What kind of value goes in this column. INTEGER is a whole number, VARCHAR is text, BOOLEAN is yes or no, TIMESTAMP is a date with a time, UUID is a long random ID." },
  primaryKey: { term: "Primary key", text: "The column that tells every row apart, like an order number. A table should have one, and no two rows may share a value." },
  unique: { term: "Unique", text: "No two rows may have the same value. Useful for things like email addresses." },
  nullable: { term: "Nullable", text: "On: this may be left empty. Off: every row must have a value." },
  defaultValue: { term: "Default value", text: "What is filled in when nobody gives a value. now() means the moment the row is added." },
  fakeData: { term: "Fake data", text: "What the made-up values should look like, such as names, emails or prices. Automatic picks from the column’s type." },
  relationshipType: { term: "Relationship type", text: "How rows pair up. One to many: a customer has many orders. One to one: a person has one passport. Many to many: students take many courses, and courses have many students." },
  children: { term: "Children", text: "How many rows of the second table each row of the first gets in generated data. For example 0 to 5 orders for each customer." },
  onDelete: { term: "On delete", text: "What happens to the connected rows when a row is deleted. For a deleted customer: delete their orders too, keep the orders without a customer, or refuse." },

  rowsPerTable: { term: "Rows per table", text: "How many made-up entries each table gets. A few hundred is enough to click through an app; thousands show whether it stays fast." },
  dataKind: { term: "Kind of data", text: "Ordinary rows, rows that add up to totals you set, or awkward values that often break apps." },
  exportFormat: { term: "Export format", text: "Not sure? Choose CSV to open it in a spreadsheet, or SQL to give it to a developer." },
  seed: { term: "Seed", text: "A starting number for the randomness. Keep it to get exactly the same data again; change it for different data." },
  batchSize: { term: "Batch size", text: "How many rows are written at a time. The normal value is fine unless your database is slow or runs out of memory." },
  migrationMode: { term: "Mode", text: "Whether existing tables are left alone, changed to match the design, or deleted and made again. Replace loses the rows that are in them." },
  migrationTarget: { term: "Target", text: "Get a file that you or a developer runs later, or let Relatrix make the change in a saved database now." },

  host: { term: "Host", text: "The address of the server the database is on, like a website’s address. Your database provider shows it on its connection page." },
  port: { term: "Port", text: "The door on that server. PostgreSQL normally uses 5432 and MySQL uses 3306." },
  databaseName: { term: "Database", text: "One server can hold several databases. This is the name of the one you want." },
  connectionString: { term: "Connection string", text: "One line that holds the address, name and password together. Most providers have a button to copy it." },

  ai: { term: "AI key", text: "A long code that lets Relatrix use an AI service on your account. That service bills you for what is used. You make one on the provider’s website, under API keys." },
  accessKey: { term: "Access key", text: "A long code that lets a program, like Claude Code or Cursor, use Relatrix for you. You choose what it may see and do, and can delete it at any time." },
  testDatabase: { term: "Test database", text: "An empty PostgreSQL server where the Lab makes a copy, tries things on it and throws it away. It must hold nothing else, so that no test can touch real data." },
  mailServer: { term: "Mail server", text: "The service that sends your email, also called SMTP. Your email provider lists its address, port and user name in its help pages. Many want an app password, which you make in your account’s security settings." },
  errorReports: { term: "Error reports", text: "Sentry is a service that collects what goes wrong in an app, so that you or a developer can look into it. There is a free plan." },
  dsn: { term: "DSN", text: "The address of one Sentry project. In Sentry, open Settings, Projects, your project, then Client Keys." },
} as const;

export type Term = keyof typeof GLOSSARY;
