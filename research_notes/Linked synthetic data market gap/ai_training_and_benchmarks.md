# Linked, realistic data as a bottleneck for AI training and evaluation

All sources below were opened directly on 1 January 2027 unless marked otherwise. Text in quotation marks is verbatim. Leaderboards are live pages: give the date with any score quoted.

## 1. What do text-to-SQL and data-agent benchmarks show about simple vs realistic enterprise databases?

### Takeaway
On benchmarks built from real private warehouses, or needing private business knowledge, the best systems still score about 14-16%. The famous Spider 2.0 "21.3%" is OUT OF DATE as a statement about current AI: its Snow leaderboard now tops 96%. The safest current headline is BEAVER (MIT and others).

### Cited Findings

**BEAVER (best current evidence; real private warehouses)**
- "the first text-to-SQL benchmark derived from private data warehouses. It comprises 9128 question-SQL pairs sourced from real-world query logs and 812 tables across 19 diverse domains." (arXiv v3, 13 May 2026; first version Sept 2024) — [BEAVER, arXiv 2409.02038](https://arxiv.org/abs/2409.02038)
- "SOTA agentic frameworks using the advanced model GPT-5.2 achieve only 10.8% accuracy. When provided with all subtask annotations as oracle hints, accuracy increases to 30.1%" (v3, May 2026) — [BEAVER](https://arxiv.org/abs/2409.02038)
- Current leaderboard top, end-to-end setting: **14.1%**, NVIDIA Auto-Ontology + Claude Opus 5.5, submitted 9 Nov 2026; next 14.0%, ReFoRCE + Claude Opus 5.5, 16 Oct 2026 — [BEAVER leaderboard](https://beaverbench.github.io/) ([raw data](https://beaverbench.github.io/data/leaderboard.json))
- On why data is hard to get: "enterprise query logs are scarce due to privacy constraints" — [BEAVER](https://arxiv.org/abs/2409.02038)
- On links between tables: "methods perform worst on join key detection, domain knowledge, and query decomposition." — [BEAVER v3 full text](https://arxiv.org/html/2409.02038v3)
- "In enterprise databases, such relationships are often implicit and not specified via foreign key constraints." — [BEAVER v3 full text](https://arxiv.org/html/2409.02038v3)
- Size comparison: "BIRD databases contain only 6.8 tables and 72.5 columns on average"; Spider 2.0 "includes only 52.6 tables and 803.6 columns per database" (inline citation removed from first quote) — [BEAVER v3 full text](https://arxiv.org/html/2409.02038v3)

**EntSQL (private business documents)**
- "On English inputs, the best evaluated system reaches only 15.9% when long-form documents are provided" (June 2026, v3 July 2026). 1,066 examples, five business domains. No later leaderboard checked — [EntSQL, arXiv 2606.03363](https://arxiv.org/abs/2606.03363)

**BIRD-Ent / Spider-Ent**
- "Evaluation on state-of-the-art models shows sharp drops, with only 39.1% EX on BIRD-Ent and 60.5% EX on Spider-Ent." Also: "Existing Text-to-SQL benchmarks remain idealized compared with enterprise scenarios". (Findings of EMNLP 2026, Oct 2026; abstract page read, not the full paper) — [ACL Anthology](https://aclanthology.org/2026.findings-emnlp.1971/)

**Spider 2.0 (historic; use only with its date)**
- "based on o1-preview, our code agent framework successfully solves only 21.3% of the tasks, compared with 91.2% on Spider 1.0 and 73.0% on BIRD." (Nov 2024, revised March 2025; ICLR 2025 Oral) — [Spider 2.0, arXiv 2411.07763](https://arxiv.org/abs/2411.07763)
- **The leaderboard has changed a lot.** Seen 1 Jan 2027: Snow 96.70 (Genloop Sentinel Agent v2 Pro); Lite 76.23 (Tencent Tianqiong Data Agent + GLM 5.2); DBT 65.6 (SignalPilot Agent). The board does not show submission dates — [Spider 2.0 site](https://spider2-sql.github.io/)
- The original 632-task setting behind the 21.3% no longer exists: "We have created a new task setting, Spider2-DBT, and removed the original Spider2 setting." (22 May 2025). So 21.3% and 96.70 are not like-for-like — [Spider 2.0 site](https://spider2-sql.github.io/)
- The Snow answers are partly public, and an audit found many wrong ones (section 3). Maintainers reported on 12 Aug 2026 an "ongoing disruption to Spider 2.0-Snow access" — [Spider2 README](https://github.com/xlang-ai/Spider2)
- The site also still displays older figures (o1-preview 17.1%, GPT-4o 10.1% vs 86.6% on Spider 1.0), which conflict with the paper's 21.3%. Use the paper — [Spider 2.0 site](https://spider2-sql.github.io/)

**BIRD**
- Original: ChatGPT "only achieves 40.08% in execution accuracy, which is still far from the human result of 92.96%" (May 2023, v3 Nov 2023) — [BIRD, arXiv 2305.03111](https://arxiv.org/abs/2305.03111)
- Current top test score: **83.62%**, SiriusAI-SQL (Tencent), 9 Dec 2026; human 92.96% — [BIRD leaderboard](https://bird-bench.github.io/)
- On the corrected 2026 Mini-Dev the top is 93.27% overall (OpenCrab + Claude Opus 5.5, 19 Dec 2026), against an "Empirical Upper Bound" of 96.80 — [BIRD leaderboard](https://bird-bench.github.io/)

**BIRD-Interact**
- "GPT-5 completes only 8.67% of tasks in c-Interact and 17.00% in a-Interact." (600-task Full set; Oct 2025, v3 March 2026; ICLR 2026 Oral) — [BIRD-Interact, arXiv 2510.05318](https://arxiv.org/abs/2510.05318)
- Since then: best a-Interact Full follow-up-phase score found in the page data is **34.50%** (openJiuwen DataSwarm + GPT-6.2 Sol, 30 Nov 2026, marked unverified, different user simulator). Same phase where GPT-5 is listed at 17.00. First-phase score for that entry is 55.83% — [BIRD-Interact site](https://bird-interact.github.io/)
- The prose on that page ("only ≈24% and ≈18%") is stale compared with its own table. Do not quote it — [BIRD-Interact site](https://bird-interact.github.io/)

**LiveSQLBench**
- Large-v1 (2 March 2026): "the industrial-scale counterpart with 18 databases (~1K columns each) and 480 tasks" — [LiveSQLBench](https://livesqlbench.ai/)
- Current top: AntQL 1.1 (Claude Opus 5.5), 12 Oct 2026: 57.00% on Base-Full v1, 53.33% on Large-v1. (57.00 is in the default table; 53.33 was read from the page's own data script, so check by switching the board to "Large") — [LiveSQLBench](https://livesqlbench.ai/)

### Inferences
- The gap has closed on public benchmarks that vendors tune against. It remains widest where schemas, links and business rules come from private organisations.
- "AI is 91% on toy databases and 21% on real ones" would be easy to rebut in January 2027. Use BEAVER, or say "in 2024".
- Low BEAVER scores have several causes (domain knowledge, query complexity, joins). They do not prove that lack of training data is the cause.

### Gaps
- No single study tests the same current model on simple and realistic databases with identical settings.
- Spider 2.0 entries have no dates on the board.

## 2. Why do enterprise agent benchmarks have to build synthetic linked company data?

### Takeaway
Their authors say it directly: real company data is private, and realistic public business data is scarce. They therefore generate whole fictional companies with linked records.

### Cited Findings
- **CRMArena-Pro (Salesforce AI Research, 24 May 2025; repo says accepted by TMLR Feb 2026):** "effective performance benchmarking is hindered by the scarcity of public, realistic business data on widely used platforms." — [arXiv 2505.18878](https://arxiv.org/abs/2505.18878)
- CRMArena-Pro: agents achieve "only around 58% single-turn success", "dropping significantly to approximately 35% in multi-turn settings." (May 2025 models) — [arXiv 2505.18878](https://arxiv.org/abs/2505.18878)
- CRMArena-Pro built 25 interconnected Salesforce objects, with "29,101 records for a B2B Org and 54,569 for a B2C Org" — [full text](https://arxiv.org/html/2505.18878v1)
- **CRMArena (Salesforce, Nov 2024, v2 Feb 2025; NAACL 2025):** robust benchmarks are absent "largely due to data privacy concerns within enterprises"; the authors cite "the need for realistic data without using real enterprise data." — [full text](https://arxiv.org/html/2411.02305)
- CRMArena uses 16 business objects "with high interconnectivity"; "90% of domain experts found the test environment to be Realistic or better". Agents succeeded in "less than 40% of the tasks with ReAct prompting, and less than 55% even with function-calling abilities." (2024 models) — [abstract](https://arxiv.org/abs/2411.02305), [full text](https://arxiv.org/html/2411.02305)
- **Era by Eon (Eon, a vendor; 9 Sept 2026 preprint):** "LLM agents for enterprise systems of record cannot be evaluated on customer production data, and no existing substitute provides ground truth." — [arXiv 2609.09853](https://arxiv.org/abs/2609.09853)
- Eon: "An agent must be developed and evaluated against data of the kind it will encounter in production, yet such data belongs to customers and is confidential." And: "vendor sandboxes contain little data and no history" — [full text](https://arxiv.org/html/2609.09853)
- Eon on linked records: "The account that appears as a CRM opportunity is the same account referenced by a support ticket and a recorded call, under one join key". Nine models scored 42.4% to 76.8%, on only 33 questions about one generated company — [full text](https://arxiv.org/html/2609.09853)
- **EnterpriseRAG-Bench (May 2026):** "there is still no widely adopted dataset that realistically reflects the nature of company-internal knowledge." They release about 500,000 synthetic documents from nine source types, "generated with cross-document coherence (grounded in shared projects, people, and initiatives)". Documents, not tables — [arXiv 2605.05253](https://arxiv.org/abs/2605.05253)
- **EnterpriseBench (Oct 2025):** "even the most capable models achieve only 41.8% task completion"; mirrors real scenarios "without using sensitive real data" — [abstract](https://arxiv.org/abs/2510.27287), [full text](https://arxiv.org/html/2510.27287v1). Its authors also warn: "Relying solely on synthetic data may affect the realism of generated tasks."
- **tau-bench (Sierra, June 2024):** chose retail and airline because "they are relatively easy to synthesize data (e.g., products, prices, flights)". gpt-4o-class agents "succeed on <50% of the tasks". HISTORIC; models have improved greatly. It does NOT cite privacy as the reason — [abstract](https://arxiv.org/abs/2406.12045), [full text](https://arxiv.org/html/2406.12045)
- **TheAgentCompany (Carnegie Mellon and others, Dec 2024, v3 Sept 2025):** "the most competitive agent can complete 30% of tasks autonomously." Data is "populated with real-world software project data, as well as data manually curated by co-authors", so it is a simulated company but not fully synthetic — [abstract](https://arxiv.org/abs/2412.14161), [full text](https://arxiv.org/html/2412.14161v3)
- TheAgentCompany leaderboard now: top **42.86%** resolved (TTE-MatrixAgent + DeepSeek-V3.2, 10 Nov 2025); 52.4% is its partial-credit score, not the resolved rate — [leaderboard](https://the-agent-company.com/#/leaderboard) (read from the site's script)
- **Thinkingbox (Aug 2026, v5 Oct 2026):** "Claude Opus 5 falls from 66.50% pass@1 to 47.53% pass^20" on stateful business workflows — [arXiv 2608.19741](https://arxiv.org/abs/2608.19741)

### Inferences
- Independent teams (Salesforce, Eon, the EnterpriseBench and EnterpriseRAG-Bench authors) keep rebuilding the same thing: a fictional company whose records agree with each other.

### Gaps
- No current official tau-bench top score was verified. Aggregators disagree (search snippets only), so do not quote one.
- No current CRMArena-Pro leaderboard score was verified.

## 3. What is documented about errors in benchmark answer keys?

### Takeaway
An expert audit in January 2026 found errors in more than half of the examples checked in two leading benchmarks. BIRD has since published corrections.

### Cited Findings
- "BIRD Mini-Dev and Spider 2.0-Snow have error rates of 52.8% and 62.8%, respectively." (Jin et al., University of Illinois; arXiv v3 19 Jan 2026; also PVLDB vol. 19) — [arXiv 2601.08778](https://arxiv.org/abs/2601.08778), [PVLDB copy, found in search, not opened](https://www.vldb.org/pvldb/vol19/p931-jin.pdf)
- Counts: 263 of 498 BIRD Mini-Dev examples; 76 of 121 Spider 2.0-Snow examples. The 121 are only those with public gold SQL, out of 547, so do not say "62.8% of Spider 2.0" — [full text](https://arxiv.org/html/2601.08778v3)
- Effect on rankings, all 16 open-source BIRD agents: "performance changes range from -7% to 31% (in relative terms) and rank changes range from -9 to +9 positions." — [arXiv 2601.08778](https://arxiv.org/abs/2601.08778)
- "annotation errors can significantly distort reported performance and rankings, potentially misguiding research directions or deployment choices." — [arXiv 2601.08778](https://arxiv.org/abs/2601.08778)
- The previous figure for BIRD Mini-Dev was 32.3% (Arcwise, 2024), as cited by the same paper — [full text](https://arxiv.org/html/2601.08778v3)
- A conference version (CIDR 2026) gives 66.1%, not 62.8%, for Spider 2.0-Snow. Seen only in a search snippet; prefer 62.8% — [CIDR page](https://vldb.org/cidrdb/2026/text-to-sql-benchmarks-are-broken-an-in-depth-analysis-of-annotation-errors.html)
- Earlier study (Feb 2024): "incorrect gold SQL queries, which then generate incorrect gold answers, has a significant impact on the benchmark's reliability." — [arXiv 2402.12243](https://arxiv.org/abs/2402.12243)
- **Since fixed in part:** BIRD's 28 Oct 2026 update "corrected annotations and replaced selected instances across SQLite, MySQL, and PostgreSQL" — [BIRD site](https://bird-bench.github.io/). The 52.8% describes the older version.
- tau-bench had the same problem: "annotation errors and underspecified tasks artificially cap model performance", leading to tau-Bench Verified (Nov 2025) — [SABER, arXiv 2512.07850](https://arxiv.org/abs/2512.07850). Its maintainers later listed "75+ task fixes" — [tau2-bench README](https://github.com/sierra-research/tau2-bench)
- Generated data can avoid hand-written answers: "Every expected answer is computed from the final records, so grading is exact." (Eon, Sept 2026) — [arXiv 2609.09853](https://arxiv.org/abs/2609.09853)

### Inferences
- When data is generated, answers can be computed rather than labelled by hand. This removes labelling mistakes, though not badly worded questions or bugs in the generator.

### Gaps
- No error audit of the October 2026 BIRD Mini-Dev was found.

## 4. Do relational foundation models need synthetic relational databases?

### Takeaway
Yes, according to 2026 papers. Real multi-table databases are "rarely public", earlier models trained on 6 to 14 of them, and more synthetic databases gave better results on real ones.

### Cited Findings
- **PluRel (Stanford, Kumo AI, SAP; 3 Feb 2026; ICML 2026):** "the diverse relational databases needed to train such models are rarely public due to privacy constraints." — [arXiv 2602.04029](https://arxiv.org/abs/2602.04029), [Stanford project page](https://star-project.stanford.edu/plurel)
- PluRel: "multi-table relational databases, which constitute the primary modality for most enterprise data worldwide, remain largely inaccessible because of privacy and business constraints" (inline citations removed). "This lack of public training data makes the development of RFMs challenging." — [full text](https://arxiv.org/html/2602.04029v2)
- PluRel: "incorporating schema structure and primary-foreign key connectivity for multi-table generation remains challenging." — [abstract](https://arxiv.org/abs/2602.04029)
- PluRel result: "scaling the number of synthetic databases improves generalization to real databases"; pretraining loss "exhibits power-law scaling with the number of synthetic databases" — [abstract](https://arxiv.org/abs/2602.04029)
- PluRel: synthetic pretraining followed by real data gave "up to +7.4% and +5.2% absolute improvements" (classification AUROC and regression R2) — [full text](https://arxiv.org/html/2602.04029v2)
- How little real data earlier models had: Griffin "utilizes only 14 databases"; the Relational Transformer "utilizes only 6 databases from RelBench, resulting in a limited pretraining corpus." — [PluRel full text](https://arxiv.org/html/2602.04029v2)
- **RDB-PFN (4 Mar 2026, v5 28 May 2026):** "high-quality RDBs are private, scarce, and structurally heterogeneous, making internet-scale pre-training infeasible." — [arXiv 2603.03805](https://arxiv.org/abs/2603.03805)
- RDB-PFN: "the first relational foundation model trained purely via synthetic data", pre-trained on "over 2 million synthetic single-table and relational tasks", with "strong few-shot performance on 19 real-world relational prediction tasks" — [arXiv 2603.03805](https://arxiv.org/abs/2603.03805)
- **RelBench (Stanford and others, 29 July 2024):** relational deep learning models "fully exploit the predictive signal encoded in primary-foreign key links", reducing human work "by more than an order of magnitude." RelBench uses real public databases and makes no case for synthetic data — [arXiv 2407.20060](https://arxiv.org/abs/2407.20060)
- **SALT (SAP, 6 Jan 2025):** linked business tables are "a significantly important yet underexplored domain". SALT itself is real ERP data, so a few real linked enterprise datasets do exist — [arXiv 2501.03413](https://arxiv.org/abs/2501.03413)
- Counterweight (31 July 2026): "exposure to a real-world schema early in training is substantially more effective than late-stage schema adaptation" — [arXiv 2607.29129](https://arxiv.org/abs/2607.29129)

### Inferences
- The evidence favours synthetic plus real data, with realistic schemas and links, not synthetic data of any kind.
- These papers use statistically varied data to pretrain predictive models on tables. They do not show that human-readable business data improves large language models.

### Gaps
- No paper was found testing realistic-looking business values (names, products, prices) against abstract synthetic values for this kind of pretraining.

## 5. What limits public human data, and private company databases, for training?

### Takeaway
Epoch AI's median estimate is that public human text is fully used around 2028 if trends continue (80% interval 2026-2032). This is a 2024 forecast about text, not about databases.

### Cited Findings
- "We estimate the effective stock of quality and repetition adjusted human-generated public text for AI training at around 300 trillion tokens. If trends continue, language models will fully utilize this stock between 2026 and 2032, or even earlier if intensely overtrained." (Epoch AI, 6 June 2024) — [Epoch AI](https://epoch.ai/publications/will-we-run-out-of-data-limits-of-llm-scaling-based-on-human-generated-data)
- Uncertainty: "90% confidence interval of 100T to 1000T" for the stock, and "80% confidence interval" for 2026-2032 — [Epoch AI](https://epoch.ai/publications/will-we-run-out-of-data-limits-of-llm-scaling-based-on-human-generated-data)
- "The median exhaustion year is 2028, and by 2032 exhaustion becomes very likely." (v2, 4 June 2024) — [full text](https://arxiv.org/html/2211.04325v2)
- "We argue that synthetic data generation, transfer learning from data-rich domains, and data efficiency improvements might support further progress." — [arXiv 2211.04325](https://arxiv.org/abs/2211.04325)
- Epoch revised its earlier forecast: "Our 2022 paper predicted that high-quality text data would be fully used by 2024, whereas our new results indicate that might not happen until 2028." — [Epoch AI](https://epoch.ai/publications/will-we-run-out-of-data-limits-of-llm-scaling-based-on-human-generated-data)
- On private databases, BEAVER: "public LLMs cannot have prior exposure to the domain-specific entities, codes, or conventions used in such databases" — [full text](https://arxiv.org/html/2409.02038v3)
- See also the PluRel, RDB-PFN, CRMArena and Eon quotes in sections 2 and 4.

### Inferences
- For a product about linked data, the "rarely public due to privacy constraints" line is more relevant and more defensible than "the internet is running out of data".

### Gaps
- No newer Epoch AI estimate was found. No evidence was found that the stock had actually run out by January 2027.
- No reliable figure was found for the share of company data held in private databases, or the share of AI projects blocked by lack of linked data. Do not quote one.
