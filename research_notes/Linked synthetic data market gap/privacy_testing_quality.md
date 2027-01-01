# Why teams cannot just use production data, and what bad synthetic data costs them

Accessed 1 January 2027. Unless marked **[NOT OPENED]** or **[SECONDARY]**, the cited page or PDF was opened and the wording checked. **[VENDOR]** = publisher sells a product that addresses the problem. Text in quotation marks is verbatim.

## 1. How common is real/sensitive data in non-production, test and AI environments, and how often does it leak?

### Takeaway
In vendor surveys of large enterprises, sensitive data in test, analytics and AI is near-universal. The newest figure for breaches or theft in non-production is 34% (2026), not the widely repeated 60% (2025). Two 2026 published regulator decisions give non-vendor, real-world proof.

### Cited Findings
**Perforce Delphix, 2026 edition [VENDOR]** (21 July 2026; 518 enterprise leaders; with Hanover Research; mainly companies over $1bn revenue and 25,000+ employees)
- "43% report audit issues or failures in non-production environments, and 34% have experienced data breaches or theft related to non-production." — [Perforce 2026 report page](https://www.perforce.com/resources/pdx/state-of-data-compliance-and-security-report/high-confidence-persistent-risk)
- "99% of organizations have data masking mandates in place, yet 84% still allow compliance exceptions"; 98% confident in protecting sensitive data; 77% concerned about non-production breaches or theft — [Press release](https://www.perforce.com/press-releases/state-of-data-compliance-security-2026)
- 57% report increasing volumes of sensitive data in non-production. Top barriers to protecting it: data quality concerns (24%) and effort (23%) — [Executive summary](https://www.perforce.com/resources/pdx/state-of-data-compliance-and-security-report)
- Sample 518, up from 280 — [Authors' letter](https://www.perforce.com/resources/pdx/state-of-data-compliance-and-security-report/letter-from-authors)
- In AI/analytics workflows: 26% say protecting data prohibits getting production-quality data; "25% say protecting data does not preserve relationships across data entities" — [2026 State of AI and Data Privacy datasheet, Aug 2026](https://www.perforce.com/system/files/2026-08/delphix-datasheet-2026-state-of-ai-data-privacy-report.pdf)

**Perforce Delphix, 2025 edition [VENDOR]** (30 Sept 2025; 280 enterprise leaders) — all from the [full PDF](https://www.perforce.com/system/files/2025-09/report-pdx-2025-state-of-data-compliance-security-report.pdf)
- "60% of organizations have experienced data breaches or theft in non-production environments, an 11% increase from last year." (relative rise: 54% to 60%, i.e. 6 points)
- Use sensitive data in: analytics 100%, software testing 95%, AI 90%, software development 78%. In testing, 70% do so "often" or "very often".
- "91% say sensitive data should be allowed in AI training and testing"; 78% are highly concerned about theft or breach of training data.
- Trade-offs experienced when protecting non-production data: slower development/testing/release cycles 54%; lower software quality 45%; less realistic or representative data 35%.
- "if a customer name is inconsistently masked across systems, integration testing breaks down." (vendor commentary, not a survey result)
- 63% use synthetic data in some capacity. On use for AI model training: 36% small scale/experimentation only; 16% "too slow/didn't scale"; 6% "not realistic enterprise data"; 3% "did not mirror enterprise data complexity"; 7% go-to solution.

**2024 edition [VENDOR]** (20 Aug 2024)
- "54% of organizations have already experienced a data breach or theft involving sensitive data in non-production environments"; 53% had audit issues/failures; 86% allow exceptions — [Press release](https://www.perforce.com/press-releases/delphix-state-data-compliance-and-security-report-reveals) (sample size not stated on that page)

**Regulator decisions (non-vendor; names redacted by the regulator; published on the EDPB site, path dated Oct 2026)**
- Estonian DPA reprimand: a staging server used for testing held an older partial 2024 database with "personal data of 381,729 data subjects" (name, email, phone, home address, IP, partial card digits, ticket purchases). "the risk materialised as a data leak." Breach of GDPR Art. 5(1)(f). Reprimand, no fine — [Decision 3858](https://www.edpb.europa.eu/system/files/2026-10/decision-no-3858_en.pdf)
- Estonian DPA admonition: un-anonymised production copies in test environments, incl. health data, affecting in Estonia 27,500 employees (current and former), 17,800 employees' children and 8,800 contact persons. "As a general rule, the use of real personal data for the development or testing of information systems is prohibited." (the same decision allows exceptions with a legal basis). Found in an audit; accessible to a limited number of employees; no external leak is described; no fine — [Decision 3971](https://www.edpb.europa.eu/system/files/2026-10/decision-no-3971_en.pdf)

### Inferences
- The regulator cases are the strongest public evidence because they are not vendor-funded.
- Delphix figures describe large enterprises, not all companies or small teams.
- 54% → 60% → 34% is not a clean trend: the 2026 sample nearly doubled and its role mix was widened on purpose. Do not claim breaches are rising or falling.

### Gaps
- No independent (non-vendor) survey of non-production breach rates was found.
- The 2026 release does not show sensitive-data use by environment; 95%/90% are 2025 figures.
- The full 2024 report (sample size) was not opened.

## 2. What regulators say about personal data in testing and AI training, and about synthetic data

### Takeaway
French, Spanish and Estonian regulators tell teams not to test on real personal data. The EDPB says a model trained on personal data is not automatically anonymous. Regulators favour synthetic data, but say it is not automatically anonymous when derived from real people's data.

### Cited Findings
**Testing**
- CNIL (France), GDPR developer's guide, sheet 11, page dated 11 June 2020: "“Real” production data should not be used during the development and testing phase. Using personal data from your production database for testing purposes is tantamount to diverting it from its original purpose." — [CNIL](https://www.cnil.fr/en/sheet-ndeg11-test-your-applications)
- AEPD (Spain) blog: "the use of personal data in development and pre-production environments, or any other testing environment, should be avoided where possible." And: "in many cases the use of synthetic data avoids the processing of personal data in development testing." It also says artificial test data should be used where possible, or data derived from real data "so that its structure is preserved but no actual personal data is contained in it". (page shows 18 April 2022) — [AEPD](https://www.aepd.es/en/prensa-y-comunicacion/blog/data-breaches-development-and-pre-production-enviroments)
- UK ICO case study (with Hazy and Nationwide; fictional "RetailBank"): "Using real customer transaction data (much of which is personal data) for testing introduces security risks, and does not comply with the data minimisation principle." The ICO marks the page as under review after the Data (Use and Access) Act — [ICO](https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/privacy-enhancing-technologies/case-studies/synthetic-data-to-test-the-effectiveness-of-a-vulnerable-persons-detection-system-in-financial-services/)
- GDPR Art. 5(1)(b),(c): data must not be "further processed in a manner that is incompatible with those purposes" and must be "limited to what is necessary" — [GDPR Art. 5 (reproduction)](https://gdpr-info.eu/art-5-gdpr/)
- HIPAA, 45 CFR 164.502(b): must "make reasonable efforts to limit protected health information to the minimum necessary to accomplish the intended purpose" — [Cornell LII](https://www.law.cornell.edu/cfr/text/45/164.502). Properly de-identified data is not individually identifiable health information, 164.514(a) — [Cornell LII](https://www.law.cornell.edu/cfr/text/45/164.514). Neither passage mentions software testing.
- NIST SP 800-53 Rev. 5, SA-3(2): "Approve, document, and control the use of live data in preproduction environments", and protect those environments at the same impact level as the live data. Not in any baseline — [CSF Tools (reproduction)](https://csf.tools/reference/nist-sp-800-53/r5/sa/sa-3/sa-3-2/)

**AI training**
- EDPB Opinion 28/2024 (adopted 17 December 2024), para 34: "AI models trained on personal data cannot, in all cases, be considered anonymous." Assessed case by case — [EDPB PDF](https://www.edpb.europa.eu/system/files/2024-12/edpb_opinion_202428_ai-models_en.pdf). This means "not always anonymous"; it does NOT mean "never anonymous", and it does not ban training on personal data.
- Same opinion, para 51: supervisory authorities should examine whether anonymous or pseudonymised data was considered, and if not used, why. Para 64: personal data may be used against bias where that cannot be achieved with "other data, including synthetic or anonymised data".

**Synthetic data**
- ICO: "You should consider synthetic data for generating non-personal data in situations where you do not need to, or cannot, share personal information." But: "The more that the synthetic data mimics real data, the greater the utility it has, but it is also more likely to reveal someone's personal information." And "any inherent biases in the information will be carried through" — [ICO synthetic data page](https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/privacy-enhancing-technologies/what-pets-are-there/synthetic-data/) (under review)

### Inferences
- The ICO's privacy warnings concern synthetic data modelled on real people's data. Data generated from a schema and rules with no real records as input avoids that route, but this is reasoning, not an ICO statement.
- Safe public claim: "Regulators say avoid it where possible". Unsafe: "It is illegal to test with production data".

### Gaps
- HHS pages blocked access; no HHS statement specifically on software testing was verified.
- **[NOT OPENED]** ICO draft guidance on anonymisation for research (consultation 24 Aug–19 Oct 2026) reportedly lists software testing as a use of synthetic data; seen in search only, final status unknown.

## 3. Is access to suitable data a blocker for AI, testing and data teams?

### Takeaway
Yes: data readiness, quality and privacy lead the obstacle lists in several surveys. Nearly all publishers have a commercial interest, and Gartner's 60% is a forecast.

### Cited Findings
**AI**
- Precisely and Drexel University LeBow (2025 survey, report Jan 2026, 505 data and analytics leaders) **[VENDOR co-sponsor]**: 88% report having the data readiness for AI, yet 43% name data readiness among their biggest obstacles; "43% of leaders citing data readiness as the most significant barrier to AI alignment" — [LeBow PDF](https://www.lebow.drexel.edu/sites/default/files/2026-01/lebow-precisely-state-data-integrity-ai-readiness-2026.pdf)
- Tonic.ai (7 April 2026; 232 business and technical leaders, Q1 2026) **[VENDOR, sells synthetic data]**: "69.8% said privacy restrictions limit their organization's ability to innovate with AI"; "52.1% said privacy or compliance concerns frequently or very frequently slow or block their ability to use unstructured data for model development" — [Tonic.ai](https://www.tonic.ai/press-releases/state-of-data-privacy-in-ai)
- **[NOT OPENED – site returned 403]** Gartner, 26 Feb 2025: predicts that through 2026 organizations will abandon 60% of AI projects unsupported by AI-ready data; 63% do not have, or are unsure they have, the right data management practices for AI (reported as 1,203 data management leaders, July 2024; one commentary says Gartner's materials disagree on sample size) — [Gartner URL](https://www.gartner.com/en/newsroom/press-releases/2025-02-26-lack-of-ai-ready-data-puts-ai-projects-at-risk). A prediction, and only for projects lacking AI-ready data. Check by hand before quoting.

**Testing**
- Perforce Delphix 2026 Test Data Management Report (518 leaders) **[VENDOR]**: "99% of respondents are waiting longer than 1 business day for a fresh full production copy of test data, with 42% waiting weeks or months"; 98% still have some manual step — [Test data bottlenecks](https://www.perforce.com/resources/pdx/state-of-test-data-management-report/test-data-bottlenecks)
- Same report: 43% cite consistent, high-quality data as a main priority for test data automation, the #1 priority — [Priorities](https://www.perforce.com/resources/pdx/state-of-test-data-management-report/ranking-test-data-priorities)
- World Quality Report 2025-26 (Capgemini, Sogeti, OpenText) — 2,000 executives, 23 countries: 43% still experimenting with AI in quality engineering, 15% scaled it enterprise-wide, data privacy concerns 67% — [Sogeti, 22 Dec 2025](https://www.sogeti.com/featured-articles/the-future-of-quality-engineering-trust-velocity-and-ai-readiness/). The base for 67% is not clear in the article.
- Same report: 95% use Gen AI to generate test data, but "only 10% have fully embedded it into their development lifecycles" — [Official consumer/retail sector extract PDF](https://www.sogeti.com/wp-content/uploads/sites/3/2025/12/WOR-2025-03-CPRD.pdf)
- **[SECONDARY, VENDOR blog]** Top test data challenges in that report (Data Quality chapter, Figure 22): lack of quality test data 51%; difficulty creating large datasets 49%; lack of accuracy in datasets 48%; compliance with data privacy regulations 47%; high cost of creating and maintaining test data 45% — [GenRocket](https://www.genrocket.com/blog/genai-for-synthetic-data/). Full report could not be downloaded.
- **[SECONDARY]** Synthetic data in testing rose from 14% in 2024 to an average of 25% in 2025 — [InformationWeek](https://www.informationweek.com/machine-learning-ai/synthetic-data-is-scaling-fast-so-are-the-risks). Conflict: a search summary of a Sogeti page gave the 2024 figure as 24%. Do not quote the growth.

**Data teams**
- dbt Labs 2025: "56% of survey respondents identified data quality as a problem." **[VENDOR]** — [dbt Labs 2025](https://www.getdbt.com/blog/state-of-analytics-engineering-2025-summary.md)
- dbt Labs 2026 (363 practitioners and leaders, late 2025–early 2026) **[VENDOR]**: "Poor data quality continues to be the most frequently reported obstacle"; 71% concerned about hallucinated or incorrect data reaching stakeholders; 83% say increasing trust in data is important, up from 66% — [dbt Labs 2026](https://www.getdbt.com/resources/state-of-analytics-engineering-2026.md); [sample](https://www.getdbt.com/blog/new-dbt-labs-report-finds-ai-driven-acceleration-is-outpacing-trust-and-governance.md). A 53% figure for 2026 appears only in a podcast listing, **[NOT OPENED]**.

### Inferences
- Speed is the best-supported testing message: waiting for a production copy is measured directly.

### Gaps
- No credible survey found on demos (lost deals, time spent on demo data).
- No credible monetary cost of unrealistic test data found. Nothing here supports a dollar figure.
- Monte Carlo surveys not checked.

## 4. Does synthetic relational data break relationships or fail fidelity checks?

### Takeaway
Yes, for generators that learn from real data: independent academic benchmarking found none of the tested methods captured the relationships across tables. The precise failure is cross-table patterns, not chiefly broken foreign keys.

### Cited Findings
- University of Ljubljana authors, arXiv, 4 Oct 2024; six methods including two commercial tools: "While some methods are better than others, no method is able to synthesize a dataset that is indistinguishable from original data." "The task is more difficult than synthesizing a single table due to the added complexity of relationships between tables." — [arXiv 2410.03411](https://arxiv.org/abs/2410.03411)
- Same paper, conclusion: "None of the methods capture the relational properties of the original data, which results in relatively poor fidelity and utility." Child tables came out worse than parent tables; the authors hypothesise errors propagate down the hierarchy — [Full text](https://arxiv.org/html/2410.03411)
- Same paper, nuance: several methods (Gretel's two models, ClavaDDPM) passed the test on the number of child rows per parent on most datasets, yet still failed the strictest cross-table detection test (Table 1).
- Peer-reviewed successor, SyntheRela (Transactions on Machine Learning Research, 2026): 6 open-source methods, 8 real-world databases, 39 tables — [ML Anthology](https://mlanthology.org/tmlr/2026/hudovernik2026tmlr-syntherela/) (abstract only opened; the "none" quotes above are from the 2024 version)
- SDGym, DataCebo (makers of SDV), arXiv, Dec 2026 **[VENDOR, not peer-reviewed]**: on 69 multi-table datasets, two dependency-modelling methods, HMA and ClavaDDPM, "fail to complete on 44 and 49 of the 69 datasets respectively". "No synthesizer has more wins than the baseline", a baseline that models every table separately and "does not learn any dependency between tables" — [arXiv 2612.13814](https://arxiv.org/pdf/2612.13814)
- Same paper: "Publicly available multi-table GRM methods are not well tested to be enterprise ready." A newer method (HSA) did beat the baseline on quality on 46 datasets, but was slower on all but 3.

### Inferences
- These benchmarks test models trained on a real database. They do not evaluate rule- or schema-based generators, so they show the problem is hard; they do not show that any other product solves it.
- Plain wording that stays true: "In a 2024 academic benchmark, none of the tested tools fully captured how the tables related to each other."

### Gaps
- No study found that measures how often LLM chat tools produce orphaned foreign keys or contradictory totals.
- No independent benchmark of schema-first generators found.

## 5. Risks of synthetic data, and what makes it work

### Takeaway
Training repeatedly on model-generated data in place of real data degrades models, and bias in the source carries into synthetic output. Keeping real data in the mix avoids collapse in tests, and validation against the intended use matters.

### Cited Findings
- Shumailov et al., Nature 631, 24 July 2024 (author correction 21 March 2025): "indiscriminate use of model-generated content in training causes irreversible defects in the resulting models, in which tails of the original content distribution disappear." — [Nature](https://www.nature.com/articles/s41586-024-07566-y)
- Counter-evidence, Gerstgrasser et al., arXiv, 2024: replacing real data tends towards collapse, but "accumulating the successive generations of synthetic data alongside the original real data avoids model collapse" — [arXiv 2404.01413](https://arxiv.org/abs/2404.01413)
- LLM-made tables: "even mild in-context biases lead to global statistical distortions" (arXiv 2025; accepted at Knowledge-Based Systems) — [arXiv 2506.09630](https://arxiv.org/abs/2506.09630)
- What works, per the ICO: check that it is "an accurate proxy for the original data", detect and correct bias, and protect outliers, e.g. with differential privacy — [ICO](https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/privacy-enhancing-technologies/what-pets-are-there/synthetic-data/)
- ICO case study checks: compare distributions, correlations between columns, downstream classification, and time patterns — [ICO case study](https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/privacy-enhancing-technologies/case-studies/synthetic-data-to-test-the-effectiveness-of-a-vulnerable-persons-detection-system-in-financial-services/)
- SDGym: after shortlisting, "it is paramount to assess the methods against domain-specific needs" — [arXiv 2612.13814](https://arxiv.org/pdf/2612.13814)

### Inferences
- Model collapse is mostly about text/image models trained recursively; it is not evidence against synthetic data for software tests or demos.
- A claim that synthetic data alone is enough to train production AI is not supported here. "Prototype, test and pipeline-check before real data is available" is safer.

### Gaps
- No quantified business cost of training on poor synthetic tabular data was found.
