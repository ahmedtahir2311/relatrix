# Synthetic tables exist; agreement between them doesn't

The gap is in agreement between tables. Free tools already produce fake rows and valid foreign keys. What is hard to find is one free, open source product that starts without real data, keeps dates and totals consistent across tables, and supplies answers you can check. In a vendor survey of 518 enterprise leaders, **only 34% said synthetic data provides referential integrity** ([Perforce Delphix, 2026](https://www.perforce.com/resources/pdx/state-of-synthetic-data-report)). AI researchers report the same shortage from their side: the varied relational databases needed to train models on linked tables are "rarely public due to privacy constraints" ([PluRel, 2026](https://arxiv.org/abs/2602.04029)). Relatrix fits this gap today for software testing, demos, pipeline checks and building evaluation databases. It does not yet fit predictive model training, because most of its columns are random and independent of each other. It also cannot claim to be first or only: a small MIT-licensed library, Misata, covers much of the same ground ([PyPI](https://pypi.org/project/misata/)). The strongest public message is therefore "linked data that agrees with itself, with answers you can check", backed by the dated facts below.

*Evidence was gathered on 1 January 2027. "Vendor" marks a publisher that sells a related product. Relatrix figures come from a check of its code and a test run on that date, on one computer; they are not independent benchmarks.*

## The gap is narrower than "nobody does this"

Existing tools fall into two families. The first **learns from real data**, so you need that data first. The free multi-table model in SDV must be fitted on real data ([SDV docs](https://docs.sdv.dev/sdv/modeling/multi-table-synthesizers/hmasynthesizer)), and its rules across tables are a paid feature ([feature comparison](https://docs.sdv.dev/sdv/explore/sdv-enterprise/compare-features)). The second family **starts from nothing** and leaves agreement to you. Faker's own guide says complex objects will most likely need your own code ([Faker guide](https://fakerjs.dev/guide/usage)). Mockaroo links tables by having you upload key values as a dataset ([Mockaroo help](https://www.mockaroo.com/help)).

Continuity is the second part of the gap. Snaplet shut down in August 2024 and released its tools as open source ([Supabase](https://supabase.com/blog/snaplet-is-now-open-source)). Neosync's repository was archived in August 2025 ([GitHub](https://github.com/nucleuscloud/neosync)). MOSTLY AI announced in March 2026 that it was ceasing operations ([Trending Topics, in German](https://www.trendingtopics.eu/mostly-ai-stellt-betrieb-ein/)), and Syntho later bought the brand ([DutchStartup.ai](https://www.dutchstartup.ai/en/news/syntho-acquires-mostly-ai-brand-and-wins-itea-award-of-excellence)).

Two competitors limit what Relatrix can claim:

| Competitor | What it offers | Limits |
|---|---|---|
| **Misata** (MIT, Python) | No real data needed; foreign keys, exact period totals and ordered dates ([PyPI](https://pypi.org/project/misata/)); known answers for dbt and text-to-SQL tests ([README](https://github.com/rasinmuhammed/misata)) | Code and YAML only; about 702 downloads in the last month ([PyPI Stats](https://pypistats.org/api/packages/misata/recent)) |
| **Tonic Fabricate** (proprietary) | Claims events that "add up over time" and built-in ground truth ([Tonic.ai](https://www.tonic.ai/products/fabricate)) | Vendor claims; the free plan is $10 of monthly credits ([pricing](https://www.tonic.ai/pricing)) |

No firm whose page was opened sizes *relational* synthetic data as its own market. Estimates for all synthetic data in 2026 run from **$0.71B** ([Mordor Intelligence](https://www.mordorintelligence.com/industry-reports/synthetic-data-market)) to **$2.45B** ([Meticulous Research](https://www.meticulousresearch.com/product/synthetic-data-generation-market-6933)). That spread largely reflects different definitions, so a market-size headline would weaken the pitch.

## Themes

### 1. Valid rows are common; consistent tables are not

**Evidence.** Besides the 34% figure, a 2024 academic benchmark of six methods, two of them commercial, found that "none of the methods capture the relational properties of the original data" ([arXiv 2410.03411](https://arxiv.org/html/2410.03411)). A December 2026 paper from DataCebo, the vendor behind SDV, reports that "no synthesizer has more wins than the baseline", which models every table separately ([arXiv 2612.13814](https://arxiv.org/pdf/2612.13814)). Both studies tested tools that learn from real data. They show that the problem is hard, not that Relatrix solves it.

**What it means for the product.** Lead with agreement and show it. In the test run, a clinic data set of **210,400 linked rows in 4 tables took about 5 seconds**, and checks on links, dates and totals found no contradictions. A SaaS set of 299,005 rows in 6 tables took about 7 seconds.

### 2. AI struggles with real company databases

**Evidence.** BEAVER, a text-to-SQL benchmark built from private data warehouses ([arXiv 2409.02038](https://arxiv.org/abs/2409.02038)), had a top end-to-end score of **14.1%** on 1 January 2027 ([leaderboard](https://beaverbench.github.io/)). Its authors say methods do worst on join key detection, domain knowledge and query decomposition ([full text](https://arxiv.org/html/2409.02038v3)). Salesforce researchers built fictional linked company data because of "the scarcity of public, realistic business data" ([CRMArena-Pro](https://arxiv.org/abs/2505.18878)).

**What it means for the product.** Testing AI agents and SQL assistants is the most credible AI use today. The low scores have several causes, so they do not prove that missing data is the reason or that Relatrix would raise them.

### 3. Answer keys are often wrong

**Evidence.** An audit published in January 2026 found errors in **52.8%** of BIRD Mini-Dev examples ([arXiv 2601.08778](https://arxiv.org/abs/2601.08778)). That describes the older version; BIRD published corrections in October 2026 ([BIRD](https://bird-bench.github.io/)). Generated data offers another route: the vendor Eon computes every expected answer from the final records ([arXiv 2609.09853](https://arxiv.org/abs/2609.09853)).

**What it means for the product.** The answer key is the most distinctive feature to show. In the test run, **5 of 5 answer-key queries gave the expected result in PostgreSQL**. Ready-made question sets for AI are still a roadmap idea.

### 4. Training demand is real, but ahead of the product

**Evidence.** PluRel, from Stanford, Kumo AI and SAP, found that more synthetic databases improved results on real ones ([arXiv 2602.04029](https://arxiv.org/abs/2602.04029)). RDB-PFN, trained purely on synthetic data, performed well on 19 real-world relational tasks ([arXiv 2603.03805](https://arxiv.org/abs/2603.03805)). Both relied on data with statistical patterns to learn.

**What it means for the product.** Relatrix output has little for a predictive model to learn, because most columns outside links, dates and totals do not influence each other. Present training as the direction, not a current feature. Columns that affect each other come first on that path, followed by labelled sets.

### 5. Real data in test systems is a proven risk

**Evidence.** The strongest proof comes from a regulator. Estonia's data protection authority reprimanded an organisation after a staging server used for testing leaked data on **381,729 people** ([Decision 3858](https://www.edpb.europa.eu/system/files/2026-10/decision-no-3858_en.pdf)). France's CNIL says real production data "should not be used during the development and testing phase" ([CNIL, 2020](https://www.cnil.fr/en/sheet-ndeg11-test-your-applications)). In a vendor survey, 34% of large enterprises reported breaches or theft linked to non-production systems ([Perforce Delphix, 2026](https://www.perforce.com/resources/pdx/state-of-data-compliance-and-security-report/high-confidence-persistent-risk)).

**What it means for the product.** "Starts from a design, not from real data" is a clear benefit. Use it as support rather than the headline: MOSTLY AI's chief executive named privacy losing relevance as one reason for closing ([Trending Topics](https://www.trendingtopics.eu/mostly-ai-stellt-betrieb-ein/)).

### 6. Teams wait for usable test data

**Evidence.** In a vendor survey of 518 leaders, 99% wait more than one business day for a fresh full production copy, and **42% wait weeks or months** ([Perforce Delphix, 2026](https://www.perforce.com/resources/pdx/state-of-test-data-management-report/test-data-bottlenecks)).

**What it means for the product.** Seconds against weeks is a strong contrast, but the two are not equivalent. Relatrix makes new data of up to 100,000 rows a table and 500,000 a job; it does not copy production. No credible survey on demo data was found, so present demos as a use case without a statistic.

## Insights and opportunities

| Insight | Opportunity | Ready today? |
|---|---|---|
| Few leaders say synthetic data keeps its links | Show one record followed across every table, with dates and totals that match | Yes |
| Benchmark answers are often wrong | Show a question, its SQL, the expected answer and the matching result | Yes, for the supported answer-key facts |
| Agent builders keep inventing fictional companies | Offer linked clinic and SaaS examples as evaluation databases | Partly; no ready-made question sets |
| Production copies are slow and risky | Offer safe data for tests, demos and CI | Yes, within the row limits |
| Open source options have lost their companies | Stress the MIT licence and active maintenance | Licence yes; maintenance must be shown over time |
| Relational AI models need varied databases | Build related columns first, then labelled sets, Parquet and a Python package | No; [roadmap ideas](../docs/plans/datasets/README.md) |

## Facts ready for public use

These wordings stay within what the sources support. Keep the date and the label.

| Suggested wording | Source | Label |
|---|---|---|
| "Only 34% of 518 enterprise leaders say synthetic data gives them referential integrity." | [Perforce Delphix, 2026](https://www.perforce.com/resources/pdx/state-of-synthetic-data-report) | Vendor survey |
| "On a benchmark built from private company data warehouses, the best AI system scored 14.1% end to end." | [BEAVER](https://beaverbench.github.io/) | Live score, 1 January 2027; recheck on the day |
| "A 2026 audit found errors in 52.8% of the examples in a leading text-to-SQL test set." | [Jin et al.](https://arxiv.org/abs/2601.08778) | Older version, since corrected |
| "Databases for training relational AI are 'rarely public due to privacy constraints'." | [PluRel](https://arxiv.org/abs/2602.04029) | Research paper, 2026 |
| "A test server leaked the data of 381,729 people." | [Estonian regulator](https://www.edpb.europa.eu/system/files/2026-10/decision-no-3858_en.pdf) | Official decision; reprimand, no fine |
| "42% wait weeks or months for a fresh full production copy of test data." | [Perforce Delphix, 2026](https://www.perforce.com/resources/pdx/state-of-test-data-management-report/test-data-bottlenecks) | Vendor survey, mostly large enterprises |
| "210,400 linked rows in 4 tables in about 5 seconds." | Relatrix test run, 1 January 2027 | Own test, one computer |

Two different Perforce findings share the number 34%: referential integrity and non-production breaches. Use only one per post. The survey pages were read through a summarising tool, so check the exact wording on the page before putting it in quotation marks.

## Claims to avoid

| Claim | Why to avoid it |
|---|---|
| "The first", "the only" or "no open source tool does this" | [Misata](https://pypi.org/project/misata/) contradicts all three. |
| "Train your AI on Relatrix data" or "makes models more accurate" | Most columns are independent, and no test shows a gain. Labelled sets are not built. |
| "Realistic" without explanation | Links, dates and totals were checked. Real-world distributions and relationships between most columns were not. |
| "AI scores 91% on simple databases and 21% on real ones" | **Outdated.** The 21.3% dates from the [2024 Spider 2.0 paper](https://arxiv.org/abs/2411.07763), and that task setting was removed. Its Snow board now shows [96.70](https://spider2-sql.github.io/), which is not directly comparable. |
| "62.8% of Spider 2.0 is wrong" | The audit covered [121 of 547 Snow examples](https://arxiv.org/html/2601.08778v3), only those with public answers. |
| "60% of companies had non-production breaches" | **Outdated vendor figure** from [2025](https://www.perforce.com/system/files/2025-09/report-pdx-2025-state-of-data-compliance-security-report.pdf). The 2026 figure is 34%, but the sample changed, so do not claim a fall either. |
| "Gartner says 60% of AI data is synthetic" | A forecast for 2024, traced only through [press coverage](https://www.techmonitor.ai/?p=399955). It was never a measurement. |
| "Synthetic data will overshadow real data by 2030" as fact | A [2022 Gartner forecast](https://gcom.pdo.aws.gartner.com/en/newsroom/press-releases/2022-06-22-is-synthetic-data-the-future-of-ai). |
| "The internet has run out of training data" | Epoch AI's [2024 estimate](https://epoch.ai/publications/will-we-run-out-of-data-limits-of-llm-scaling-based-on-human-generated-data) gives a range of 2026 to 2032, and it covers text, not databases. |
| "Testing with production data is illegal" | Regulators advise against it, but the [Estonian decision](https://www.edpb.europa.eu/system/files/2026-10/decision-no-3971_en.pdf) allows exceptions with a legal basis. |
| "GDPR compliant" or "guaranteed anonymous" | Compliance depends on how the data is used. Say "needs no real records". |
| "NVIDIA paid $320 million for Gretel" | $320M was Gretel's [earlier valuation](https://siliconangle.com/2025/03/19/nvidia-reportedly-acquires-gretel-320m-strengthen-ai-training-tools/); the reported price was higher and unconfirmed. |
| "SDV is open source" or "MOSTLY AI went bankrupt" | SDV's [licence](https://raw.githubusercontent.com/sdv-dev/SDV/main/LICENSE) says it is not open source. An outsider's insolvency claim about MOSTLY AI was [denied and later withdrawn](https://www.trendingtopics.eu/mostly-ai-stellt-betrieb-ein/). |
| "Billions of rows", "any size" or Parquet and Python support | The limits are 100,000 rows a table and 500,000 a job. Exports are SQL, CSV and JSON. |

## Conclusion

Competitors can match almost any adjective, so proof is the better position. A post that follows one patient through four tables and then shows a query returning the promised answer makes a claim readers can check. Few rivals advertise known answers, and the repeated errors in published benchmarks give that feature a reason to exist.

The AI training story should be earned in order. Evaluation databases and answer keys suit the product now, while training needs columns that influence each other and a published test on real data. Three unknowns remain: how much demand exists for relational synthetic data specifically, whether buyers will pay for it, and how Relatrix compares with Misata and Fabricate in a direct test. That comparison is the most useful next piece of evidence, since neither tool was installed for this research.
