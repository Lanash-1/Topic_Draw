/*
 * The ready-made topic library. A new visitor starts with no topics and can
 * load these domains from the Add topics page.
 *
 * Each domain has:
 *   id     stable key (do not change once people have history)
 *   name   full name, short = label used on the small chips
 *   hue    colour angle for the domain's dot and background tint
 *   hint   word added to web searches so "Rust" finds the language
 *   plan   four study prompts used to build the plan for a drawn topic
 *   groups [group name, [ [title, one-line description, "key idea|key idea|key idea"], ... ]]
 *
 * To add a ready-made topic, add a row. Topics added from the site itself
 * are stored in the browser, not in this file.
 */
window.TOPIC_LIBRARY = [
  {
    id: "software",
    name: "Software engineering",
    short: "Software",
    hue: 255,
    hint: "programming",
    plan: {
      core: "How does it work under the hood? Sketch the moving parts and how data flows between them.",
      practice: "Build or run the smallest thing that uses it. A ten-line demo counts.",
      edge: "Where does it break down? Note its limits, its trade-offs and what you would use instead.",
      build: "Build a small project that leans on it, then write down what surprised you."
    },
    groups: [
      ["Languages", [
        ["Java", "Class-based language that runs on the JVM", "JVM and bytecode|collections|threads and executors"],
        ["Kotlin", "Concise JVM language and the default for Android", "null safety|coroutines|extension functions"],
        ["Python", "Readable scripting language with a library for everything", "data model|generators|virtual environments"],
        ["JavaScript", "The language of the browser, and of Node.js", "event loop|closures|prototypes"],
        ["TypeScript", "JavaScript with a static type system on top", "structural typing|generics|type narrowing"],
        ["Go", "Small compiled language built for network services", "goroutines|channels|interfaces"],
        ["Rust", "Systems language that guarantees memory safety at compile time", "ownership|borrowing|traits"],
        ["SQL", "Declarative language for querying relational data", "joins|aggregation|window functions"]
      ]],
      ["Frontend", [
        ["React", "Library for building interfaces from components and state", "components and hooks|reconciliation|state management"],
        ["HTML and accessibility", "Semantic markup that works for every user and device", "landmarks|ARIA|keyboard navigation"],
        ["CSS layout", "Flexbox, grid and the box model", "flexbox|grid|responsive units"],
        ["Browser rendering", "How a browser turns HTML, CSS and JavaScript into pixels", "critical rendering path|layout and paint|compositing"],
        ["Web performance", "Measuring and improving how fast pages load and respond", "Core Web Vitals|caching|code splitting"]
      ]],
      ["Mobile", [
        ["Android app architecture", "Structuring apps so that screens, state and data stay separate", "activity lifecycle|ViewModel|dependency injection"],
        ["Jetpack Compose", "Declarative UI toolkit for Android", "recomposition|state hoisting|side effects"],
        ["SwiftUI", "Declarative UI framework for Apple platforms", "state and bindings|view identity|layout"],
        ["Offline-first apps", "Apps that keep working without a connection and sync later", "local storage|sync conflicts|background work"]
      ]],
      ["Backend", [
        ["REST API design", "Conventions for resource-based HTTP APIs", "resources and verbs|status codes|pagination and versioning"],
        ["GraphQL", "Query language that lets clients ask for exactly the data they need", "schema|resolvers|the N+1 problem"],
        ["gRPC", "Binary RPC framework built on HTTP/2 and Protocol Buffers", "protobuf|streaming|deadlines"],
        ["Authentication and OAuth 2.0", "Proving who a user is and delegating access safely", "sessions vs tokens|OAuth flows|JWT"],
        ["WebSockets and real-time", "Keeping a two-way connection open between client and server", "the handshake|server-sent events|scaling connections"],
        ["Message queues", "Decoupling services with asynchronous messages", "delivery guarantees|consumer groups|dead-letter queues"],
        ["Apache Kafka", "Distributed log for high-volume event streams", "partitions|offsets|consumer groups"]
      ]],
      ["Data stores", [
        ["Redis", "In-memory data store used for caching, queues and more", "data structures|persistence|eviction policies"],
        ["PostgreSQL", "Feature-rich open-source relational database", "MVCC|query planner|extensions"],
        ["Database indexing", "Data structures that make lookups fast", "B-trees|composite indexes|query plans"],
        ["Transactions and isolation", "How databases keep concurrent changes correct", "ACID|isolation levels|locking vs MVCC"],
        ["NoSQL data models", "Document, key-value, wide-column and graph databases", "document stores|wide-column stores|when to denormalize"],
        ["Caching strategies", "Storing results to avoid repeating expensive work", "cache-aside|invalidation|TTLs and stampedes"]
      ]],
      ["Infrastructure", [
        ["Docker", "Packaging apps and their dependencies into containers", "images and layers|namespaces and cgroups|multi-stage builds"],
        ["Kubernetes", "Orchestrating containers across a cluster of machines", "pods and deployments|services|scheduling"],
        ["CI/CD pipelines", "Automating build, test and release", "pipeline stages|artifacts|deployment strategies"],
        ["Linux fundamentals", "Processes, files and permissions on the OS that runs most servers", "processes and signals|file permissions|shell pipelines"],
        ["Networking basics", "How data moves between machines", "TCP vs UDP|DNS|the TLS handshake"],
        ["HTTP", "The protocol behind the web, from 1.1 to 3", "methods and headers|caching|HTTP/2 and HTTP/3"],
        ["Observability", "Understanding a running system from its logs, metrics and traces", "structured logging|metrics and SLOs|distributed tracing"]
      ]],
      ["System design", [
        ["Load balancing", "Spreading traffic across servers", "layer 4 vs layer 7|balancing algorithms|health checks"],
        ["Consistent hashing", "Distributing keys so that adding a node moves only a few of them", "the hash ring|virtual nodes|rebalancing"],
        ["CAP theorem and consistency", "What distributed systems give up when the network fails", "CAP|eventual consistency|linearizability"],
        ["Replication and sharding", "Scaling a database beyond one machine", "leader and followers|partition keys|rebalancing"],
        ["Rate limiting", "Protecting services from too many requests", "token bucket|sliding window|distributed counters"],
        ["Microservices vs monoliths", "The trade-offs in how you split a system", "service boundaries|communication|operational cost"],
        ["Consensus and Raft", "Getting a cluster to agree on one sequence of events", "leader election|log replication|quorums"]
      ]],
      ["Computer science", [
        ["Big-O and complexity", "Reasoning about how algorithms scale", "time vs space|amortized analysis|common growth rates"],
        ["Hash tables", "Constant-time lookups and how collisions are handled", "hash functions|chaining vs open addressing|resizing"],
        ["Trees and graphs", "Hierarchical and networked data, and how to traverse it", "BFS and DFS|balanced trees|shortest paths"],
        ["Dynamic programming", "Solving problems by reusing answers to subproblems", "memoization|tabulation|defining the state"],
        ["Concurrency", "Running tasks at once without corrupting shared state", "threads vs async|locks and deadlocks|race conditions"],
        ["Memory management", "How programs allocate and reclaim memory", "stack vs heap|garbage collection|leaks"],
        ["Operating systems", "What the OS does between your program and the hardware", "processes and threads|virtual memory|system calls"]
      ]],
      ["Practices", [
        ["Git internals", "How Git stores history as a graph of snapshots", "objects and refs|merge vs rebase|the reflog"],
        ["Testing strategy", "Choosing what to test and at which level", "unit vs integration|test doubles|flaky tests"],
        ["Design patterns", "Reusable solutions to recurring design problems", "creational|structural|behavioural"],
        ["SOLID and clean architecture", "Principles for code that stays easy to change", "single responsibility|dependency inversion|boundaries"],
        ["Web security", "The common attacks on web apps and how to stop them", "XSS and CSRF|SQL injection|OWASP Top 10"],
        ["Code review", "Giving and receiving feedback on changes", "what to look for|keeping changes small|tone"]
      ]]
    ]
  },

  {
    id: "finance",
    name: "Finance and money",
    short: "Finance",
    hue: 150,
    hint: "finance",
    plan: {
      core: "Explain it in plain words, then work one real example with numbers.",
      practice: "Apply it to your own money: run the calculation with your real figures.",
      edge: "Who gains, who pays, and what can go wrong? List the risks and the costs.",
      build: "Make a simple spreadsheet model of it and see how the result changes as you vary the inputs."
    },
    groups: [
      ["Foundations", [
        ["How money works", "What money is, who creates it and why it holds value", "functions of money|central banks|money supply"],
        ["Compound interest", "Growth on growth, the engine behind both saving and debt", "simple vs compound|rule of 72|compounding frequency"],
        ["Inflation", "Why prices rise and what that does to savings", "price indexes|real vs nominal returns|causes"],
        ["Time value of money", "Why money today is worth more than the same amount later", "present value|discount rate|annuities"],
        ["Risk and return", "Why higher expected returns come with more uncertainty", "volatility|risk premium|diversification"]
      ]],
      ["Personal finance", [
        ["Budgeting", "Deciding where your income goes before it is spent", "50/30/20 rule|zero-based budgets|tracking spending"],
        ["Emergency funds", "Cash set aside for the surprises", "how much to hold|where to keep it|when to use it"],
        ["Credit scores", "How lenders rate your reliability as a borrower", "what moves the score|credit reports|improving it"],
        ["Income tax", "How income is taxed and how to plan for it", "tax slabs|deductions|filing a return"],
        ["Insurance", "Paying a small certain cost to avoid a large uncertain one", "term life cover|health cover|premiums and deductibles"],
        ["Retirement planning", "Building enough to stop working one day", "how much you need|retirement accounts|safe withdrawal rate"]
      ]],
      ["Loans and credit", [
        ["How loans work", "Principal, interest and the schedule that pays them down", "EMIs|amortization|fixed vs floating rates"],
        ["Home loans", "Borrowing to buy property", "down payment|tenure|prepayment"],
        ["Credit cards", "Short-term credit, rewards and how the interest really works", "billing cycle|APR|the minimum-payment trap"],
        ["Good debt and bad debt", "When borrowing builds wealth and when it erodes it", "cost of debt|leverage|payoff methods"]
      ]],
      ["Investing", [
        ["Stocks", "Owning a share of a company", "what a share is|dividends|why prices move"],
        ["Bonds", "Lending to governments and companies in return for interest", "coupon and yield|duration|credit risk"],
        ["Mutual funds and ETFs", "Pooled investments that hold many securities", "active vs passive|expense ratio|NAV"],
        ["Index investing", "Buying the whole market instead of picking winners", "index funds|low costs|tracking error"],
        ["Asset allocation", "Dividing money between stocks, bonds and other assets", "risk tolerance|rebalancing|age-based mixes"],
        ["Regular investing", "Putting in a fixed amount on a schedule, also known as a SIP or dollar-cost averaging", "averaging your cost|discipline|lump sum vs instalments"],
        ["Valuing a company", "Estimating what a business is worth", "P/E ratio|discounted cash flow|margin of safety"],
        ["Financial statements", "What the income statement, balance sheet and cash flow statement tell you", "revenue and profit|assets and liabilities|free cash flow"],
        ["Real estate investing", "Property as an investment", "rental yield|leverage|REITs"],
        ["Gold and commodities", "Investing in physical goods", "inflation hedge|ways to hold them|what drives prices"]
      ]],
      ["Markets", [
        ["How the stock market works", "Exchanges, brokers and how a trade gets matched", "order book|market makers|settlement"],
        ["IPOs", "How a private company lists its shares", "pricing|book building|lock-in periods"],
        ["Options and futures", "Contracts whose value depends on another asset", "calls and puts|hedging|leverage"],
        ["Bull and bear markets", "Market cycles and how investors behave in them", "corrections|sentiment|historical recoveries"],
        ["Cryptocurrency", "Digital money secured by cryptography", "blockchains|Bitcoin vs Ethereum|volatility and custody"],
        ["Foreign exchange", "How currencies are priced against each other", "exchange rates|what moves them|hedging"]
      ]],
      ["Economics", [
        ["Interest rates and central banks", "How the price of money is set", "policy rates|inflation targeting|how changes reach you"],
        ["Supply and demand", "How prices form in a market", "equilibrium|elasticity|shifts vs movements"],
        ["GDP and economic growth", "Measuring the size and health of an economy", "components of GDP|real vs nominal|what GDP misses"],
        ["Recessions and business cycles", "Why economies expand and contract", "leading indicators|causes|policy responses"],
        ["Behavioural finance", "The mental shortcuts that cost investors money", "loss aversion|herd behaviour|overconfidence"]
      ]]
    ]
  },

  {
    id: "data-ai",
    name: "Data and AI",
    short: "Data and AI",
    hue: 295,
    hint: "machine learning",
    plan: {
      core: "What goes in, what comes out, and what happens in between? Work a tiny example by hand.",
      practice: "Try it in a notebook on a small dataset, or step through someone else's worked example.",
      edge: "When does it fail? Note the assumptions it makes and how you would spot it going wrong.",
      build: "Run a small experiment from start to finish and write up what you found."
    },
    groups: [
      ["Statistics", [
        ["Probability", "Putting numbers on uncertainty", "conditional probability|Bayes' theorem|independence"],
        ["Probability distributions", "The shapes that data takes", "normal|binomial and Poisson|central limit theorem"],
        ["Hypothesis testing", "Deciding whether an effect is real or just noise", "p-values|confidence intervals|type I and II errors"],
        ["A/B testing", "Running controlled experiments on a product", "randomization|sample size|the peeking problem"],
        ["Correlation and causation", "Telling an association from a cause", "confounders|randomized trials|causal diagrams"]
      ]],
      ["Machine learning", [
        ["Linear and logistic regression", "The workhorse models for prediction and classification", "least squares|log-odds|regularization"],
        ["Decision trees and random forests", "Models that split data with simple rules", "splitting criteria|bagging|feature importance"],
        ["Gradient boosting", "Building one strong model out of many weak ones", "boosting|XGBoost|controlling overfitting"],
        ["Overfitting and regularization", "Why models memorize, and how to stop them", "bias-variance trade-off|L1 and L2|early stopping"],
        ["Model evaluation", "Measuring whether a model is any good", "precision and recall|ROC and AUC|cross-validation"],
        ["Clustering", "Finding groups in unlabelled data", "k-means|hierarchical clustering|DBSCAN"],
        ["Feature engineering", "Turning raw data into inputs a model can use", "encoding|scaling|data leakage"],
        ["Recommender systems", "Suggesting items people are likely to want", "collaborative filtering|content-based methods|cold start"]
      ]],
      ["Deep learning", [
        ["Neural networks", "Layers of simple units that learn complex functions", "neurons and activations|backpropagation|gradient descent"],
        ["Convolutional networks", "Networks built for images", "convolutions|pooling|transfer learning"],
        ["Transformers", "The architecture behind modern language models", "self-attention|positional encoding|encoder vs decoder"],
        ["Embeddings", "Representing meaning as vectors", "word vectors|similarity search|vector databases"],
        ["Large language models", "Models trained to predict text, and what they can do", "tokens|context window|sampling"],
        ["Retrieval-augmented generation", "Grounding a model's answers in your own documents", "chunking|retrieval|evaluation"],
        ["Prompt engineering", "Writing instructions that models follow reliably", "clear instructions|examples|structured output"],
        ["AI agents and tool use", "Models that plan and take actions through tools", "tool calling|agent loops|guardrails"],
        ["Fine-tuning", "Adapting a pretrained model to your task", "full fine-tuning vs LoRA|training data|when not to"],
        ["Diffusion models", "Generating images by removing noise step by step", "forward and reverse process|latent space|guidance"],
        ["Reinforcement learning", "Learning by trial, error and reward", "policies|exploration vs exploitation|Q-learning"]
      ]],
      ["Data engineering", [
        ["Data pipelines and ETL", "Moving and reshaping data between systems", "batch vs streaming|orchestration|idempotency"],
        ["Data warehouses and lakes", "Where analytical data lives", "columnar storage|star schema|the lakehouse"],
        ["Data visualization", "Choosing a chart that shows the truth", "chart selection|visual encoding|misleading graphs"],
        ["MLOps", "Running models reliably in production", "model serving|monitoring drift|reproducibility"]
      ]],
      ["AI and society", [
        ["AI safety and alignment", "Making sure capable AI systems do what people intend", "specification problems|interpretability|evaluations"],
        ["Bias and fairness in ML", "How models inherit and amplify unfair patterns", "sources of bias|fairness metrics|mitigation"]
      ]]
    ]
  },

  {
    id: "product",
    name: "Product and design",
    short: "Product",
    hue: 335,
    hint: "product design",
    plan: {
      core: "What problem does this solve for the user or the team? Find two real products that do it well.",
      practice: "Apply it to an app you use every day: critique it, or redesign one screen.",
      edge: "When is it misused? Find an example where it went wrong and say why.",
      build: "Do a small case study: pick a product, apply the idea in full, and write one page on it."
    },
    groups: [
      ["Product thinking", [
        ["Jobs to be done", "Understanding what customers hire a product to do", "the job statement|forces of switching|interviews"],
        ["Product-market fit", "Knowing when a product truly meets demand", "signals|retention curves|the 40 percent test"],
        ["Product specs", "Describing what to build and why", "problem statement|scope and non-goals|success metrics"],
        ["Prioritization", "Choosing what to build next", "RICE scoring|impact vs effort|opportunity cost"],
        ["Product metrics", "Measuring whether a product is working", "north-star metric|funnels|retention cohorts"],
        ["Roadmaps", "Communicating direction without promising dates you cannot keep", "now, next, later|outcomes vs outputs|stakeholder alignment"],
        ["MVPs and experiments", "Learning the most with the least building", "riskiest assumption|prototypes|fake-door tests"],
        ["Pricing", "Deciding what to charge and how", "value-based pricing|tiers|willingness to pay"],
        ["Growth loops", "How products grow through their own use", "acquisition loops|virality|network effects"]
      ]],
      ["User research", [
        ["User interviews", "Learning from conversations without leading the witness", "open questions|recruiting|synthesis"],
        ["Usability testing", "Watching people use your product to find what breaks", "task design|think-aloud|severity ratings"],
        ["Personas and journey maps", "Summarizing who users are and what they go through", "evidence-based personas|journey stages|pain points"],
        ["Surveys", "Asking many people a few good questions", "question wording|sampling bias|NPS"]
      ]],
      ["Design", [
        ["Visual hierarchy", "Guiding the eye to what matters first", "size and weight|contrast|white space"],
        ["Typography", "Choosing and setting type so text is easy to read", "type scale|line length|pairing typefaces"],
        ["Colour theory", "Using colour with intent", "contrast|palettes|colour and meaning"],
        ["Layout and grids", "Arranging elements with a consistent structure", "columns|spacing systems|alignment"],
        ["Gestalt principles", "How people perceive groups and patterns", "proximity|similarity|closure"],
        ["Design systems", "Shared components and rules that keep a product consistent", "design tokens|components|governance"],
        ["Accessibility", "Designing for people of all abilities", "WCAG|contrast and focus|screen readers"],
        ["Mobile design patterns", "Conventions for small touch screens", "navigation patterns|thumb zones|platform guidelines"],
        ["Forms and input", "Making data entry quick and forgiving", "labels|validation|error messages"],
        ["Onboarding", "Getting new users to value quickly", "first-run experience|empty states|progressive disclosure"],
        ["UX writing", "The words inside the interface", "clarity|voice and tone|button labels"],
        ["Motion design", "Using animation to explain rather than decorate", "easing|duration|transitions"],
        ["Information architecture", "Organizing content so people can find it", "navigation|card sorting|labelling"],
        ["Dark patterns", "Design tricks that work against the user, and why to avoid them", "confirmshaming|forced continuity|ethical alternatives"],
        ["Prototyping", "Testing ideas before building them", "levels of fidelity|tools|what you want to learn"]
      ]]
    ]
  },

  {
    id: "business",
    name: "Business and startups",
    short: "Business",
    hue: 85,
    hint: "business",
    plan: {
      core: "What is the idea, and which decision does it help you make? Find one company that shows it.",
      practice: "Apply it to a business you know well: your workplace, a local shop, or an idea of your own.",
      edge: "Where does it fail or get oversold? Look for a counter-example.",
      build: "Write a one-page analysis of a real company through this lens."
    },
    groups: [
      ["Strategy", [
        ["Business models", "How a company creates value and gets paid for it", "revenue streams|business model canvas|marketplaces vs subscriptions"],
        ["Competitive moats", "What keeps competitors from copying a business", "network effects|switching costs|economies of scale"],
        ["Porter's five forces", "Analysing the competition in an industry", "rivalry|supplier and buyer power|new entrants"],
        ["Unit economics", "Whether each customer makes or loses money", "customer acquisition cost|lifetime value|payback period"],
        ["Disruptive innovation", "How small entrants topple established leaders", "low-end disruption|sustaining vs disruptive|the incumbent's dilemma"],
        ["OKRs and goal setting", "Setting goals that focus a team", "objectives vs key results|cadence|common mistakes"]
      ]],
      ["Startups", [
        ["Lean startup", "Building a company through fast experiments", "build, measure, learn|pivots|validated learning"],
        ["Venture capital", "How startups raise money and what investors expect", "funding rounds|term sheets|dilution"],
        ["Equity and cap tables", "Who owns what in a company", "vesting|stock options|dilution"],
        ["Pitch decks", "Telling a company's story to investors", "problem and solution|traction|the ask"],
        ["Bootstrapping", "Growing a business on its own revenue", "profit first|constraints|trade-offs against funding"]
      ]],
      ["Marketing and sales", [
        ["Positioning", "Defining what you are, for whom, and against what", "target customer|category|differentiation"],
        ["Marketing funnels", "The path from stranger to customer", "awareness to conversion|channels|attribution"],
        ["Content marketing and SEO", "Earning attention through useful content and search", "keywords|search intent|backlinks"],
        ["Brand building", "What people think and feel about a company", "identity|consistency|brand equity"],
        ["Sales fundamentals", "Helping a customer decide to buy", "discovery questions|handling objections|pipeline"],
        ["Copywriting", "Writing that persuades", "headlines|benefits over features|calls to action"],
        ["Customer retention", "Keeping the customers you worked to win", "churn|onboarding|loyalty"]
      ]],
      ["Operations and people", [
        ["Accounting basics", "The language businesses use to keep score", "double-entry bookkeeping|accrual vs cash|profit vs cash flow"],
        ["Supply chains", "How goods get from raw material to customer", "inventory|logistics|the bullwhip effect"],
        ["Hiring", "Finding and choosing the right people", "role scorecards|structured interviews|reducing bias"],
        ["Management basics", "Getting results through other people", "one-on-ones|delegation|feedback"],
        ["Negotiation", "Reaching agreements that work for both sides", "BATNA|anchoring|interests vs positions"],
        ["Decision-making", "Choosing well under uncertainty", "expected value|reversible vs irreversible|pre-mortems"],
        ["Company culture", "The unwritten rules of how work gets done", "values in practice|incentives|psychological safety"],
        ["Contracts and intellectual property", "The legal ground rules of doing business", "contract basics|trademarks vs patents|NDAs"]
      ]]
    ]
  },

  {
    id: "science",
    name: "Science",
    short: "Science",
    hue: 195,
    hint: "science",
    plan: {
      core: "Explain what happens and why, step by step, as you would to a curious twelve-year-old.",
      practice: "Find it in the real world: an experiment, a simulation, or something you can observe today.",
      edge: "What is still unknown or debated? What evidence convinced scientists of the rest?",
      build: "Draw a one-page illustrated explainer, or run a simple experiment and record the result."
    },
    groups: [
      ["Physics", [
        ["Newton's laws of motion", "The rules that govern everyday movement", "inertia|force and acceleration|action and reaction"],
        ["Energy and thermodynamics", "How energy moves and why it spreads out", "conservation of energy|entropy|heat engines"],
        ["Electricity and magnetism", "Two faces of one force", "charge and current|fields|induction"],
        ["Special relativity", "What happens to time and space near the speed of light", "time dilation|relativity of simultaneity|mass-energy equivalence"],
        ["Quantum mechanics", "The strange rules of the very small", "wave-particle duality|uncertainty principle|superposition"],
        ["Light and optics", "How light travels, bends and forms images", "reflection and refraction|lenses|the spectrum"]
      ]],
      ["Space", [
        ["The Big Bang", "How the universe began and grew", "cosmic expansion|microwave background|the early universe"],
        ["Life cycle of stars", "From gas cloud to white dwarf, neutron star or black hole", "fusion|the main sequence|supernovae"],
        ["Black holes", "Where gravity wins", "event horizon|how they form|Hawking radiation"],
        ["The solar system", "Our neighbourhood in space", "how planets form|inner vs outer planets|moons"],
        ["Orbits and rockets", "How we get to space and stay there", "orbital velocity|the rocket equation|gravity assists"],
        ["Exoplanets and the search for life", "Finding worlds around other stars", "transit method|habitable zone|biosignatures"]
      ]],
      ["Chemistry", [
        ["Atoms and the periodic table", "What matter is made of, and why the elements line up as they do", "protons, neutrons and electrons|periodic trends|electron shells"],
        ["Chemical bonds", "How atoms stick together", "ionic bonds|covalent bonds|metallic bonds"],
        ["Acids and bases", "Substances that give up or accept protons", "the pH scale|neutralization|buffers"],
        ["Reaction rates and catalysts", "Why some reactions are fast and others slow", "activation energy|catalysts|temperature and concentration"]
      ]],
      ["Life", [
        ["DNA and genetics", "The code of life and how it is inherited", "genes|replication|dominant and recessive traits"],
        ["Evolution", "How species change over generations through natural selection", "variation|selection|common descent"],
        ["Cells", "The basic unit of life", "organelles|membranes|cell division"],
        ["The immune system", "How the body defends itself", "innate vs adaptive immunity|antibodies|vaccines"],
        ["The human brain", "How billions of neurons produce thought and memory", "neurons and synapses|brain regions|plasticity"],
        ["Photosynthesis and respiration", "How living things capture and spend energy", "chloroplasts|ATP|the carbon cycle"],
        ["CRISPR and gene editing", "Rewriting DNA with precision", "how Cas9 cuts|applications|ethics"],
        ["Viruses and bacteria", "The microbes that shape our health", "how they differ|infection|antibiotic resistance"]
      ]],
      ["Earth", [
        ["Plate tectonics", "Why continents drift and the ground shakes", "plate boundaries|earthquakes|volcanoes"],
        ["Climate change", "Why the planet is warming and what follows", "the greenhouse effect|the evidence|mitigation"],
        ["Weather", "What drives wind, rain and storms", "air pressure|fronts|the water cycle"],
        ["Ecosystems", "How living things depend on each other", "food webs|energy flow|biodiversity"],
        ["Renewable energy", "Power from sun, wind and water", "solar cells|wind turbines|storage"],
        ["The scientific method", "How we come to know things", "hypotheses|controls|peer review"]
      ]]
    ]
  },

  {
    id: "history",
    name: "History and society",
    short: "History",
    hue: 50,
    hint: "history",
    plan: {
      core: "What happened, when, and who was involved? Put the key events on a timeline.",
      practice: "Read or watch one first-hand account or primary source from the period.",
      edge: "Why did it happen, and what do historians still disagree on?",
      build: "Trace three ways it still shapes the world today, and write a short essay on one."
    },
    groups: [
      ["Ancient world", [
        ["Indus Valley civilization", "One of the world's first urban cultures, along the Indus river", "city planning|trade networks|theories of decline"],
        ["Ancient Egypt", "Three thousand years of kingdoms along the Nile", "pharaohs and dynasties|pyramids|hieroglyphs"],
        ["Ancient Greece", "City-states that shaped philosophy, politics and science", "Athens and Sparta|democracy|the philosophers"],
        ["The Roman Empire", "From republic to empire to collapse", "republic to empire|law and engineering|the fall of Rome"],
        ["The Maurya and Gupta empires", "Two empires that united and enriched ancient India", "Ashoka|administration|science and art"],
        ["Ancient China and the Silk Road", "Early dynasties and the trade routes that linked continents", "Qin and Han dynasties|trade goods|the spread of ideas"]
      ]],
      ["Medieval to early modern", [
        ["The Islamic Golden Age", "Centuries of advances in science, medicine and mathematics", "House of Wisdom|algebra and optics|the translation movement"],
        ["The Mongol Empire", "The largest connected land empire in history", "Genghis Khan|conquest and trade|legacy"],
        ["The Renaissance", "Europe's revival of art and learning", "humanism|art and science|the printing press"],
        ["The Mughal Empire", "The dynasty that ruled much of South Asia for three centuries", "Akbar's administration|architecture|decline"],
        ["The age of exploration", "When sea routes tied the continents together", "navigation|colonization|the Columbian exchange"],
        ["The Scientific Revolution", "A new way of understanding nature through observation and mathematics", "Copernicus to Newton|experiment|scientific societies"]
      ]],
      ["Modern era", [
        ["The French Revolution", "The uprising that ended a monarchy and reshaped Europe", "causes|the Terror|Napoleon"],
        ["The Industrial Revolution", "How machines changed work, cities and daily life", "steam power|factories|urbanization"],
        ["Colonialism and decolonization", "How empires were built, and how they ended", "empire building|economic extraction|independence movements"],
        ["The Indian independence movement", "The long struggle to end British rule in India", "1857 to 1947|non-violent resistance|partition"],
        ["World War I", "The first industrial-scale global war", "the alliance system|trench warfare|the Treaty of Versailles"],
        ["World War II", "The deadliest conflict in history", "the rise of fascism|major theatres|the post-war order"],
        ["The Cold War", "Four decades of rivalry between the United States and the Soviet Union", "ideology|the arms race|proxy wars"],
        ["Civil rights movements", "Campaigns for equal rights under the law", "segregation and apartheid|non-violent protest|landmark laws"],
        ["The space race", "The contest that put people on the Moon", "Sputnik|the Apollo programme|technology spin-offs"],
        ["History of the internet", "From a research network to the web in your pocket", "packet switching|the World Wide Web|commercialization"]
      ]],
      ["Ideas and society", [
        ["Democracy", "Rule by the people, in its many forms", "direct vs representative|separation of powers|voting systems"],
        ["Capitalism and socialism", "Two ways of organizing an economy", "markets|ownership|mixed economies"],
        ["Human rights", "The idea that every person has rights simply by being human", "the Universal Declaration|civil vs economic rights|enforcement"],
        ["World religions", "The major faiths, where they began and what they teach", "origins|core beliefs|practices"],
        ["Ethics", "How philosophers reason about right and wrong", "consequences|duties|virtues"],
        ["Stoicism", "An ancient philosophy for staying steady under pressure", "what you control|virtue|daily practices"],
        ["The history of money", "From barter and coins to banknotes and bits", "commodity money|the gold standard|fiat currency"],
        ["Globalization", "How trade, travel and technology tied the world's economies together", "trade|supply chains|winners and losers"]
      ]]
    ]
  },

  {
    id: "health",
    name: "Health and mind",
    short: "Health",
    hue: 15,
    hint: "health",
    plan: {
      core: "What does the evidence say? Separate what is well established from what is hype.",
      practice: "Try one small change today and note how it goes.",
      edge: "What are the common myths, and who should be careful with this advice?",
      build: "Design a two-week experiment on yourself and set up a simple way to track it."
    },
    groups: [
      ["Body", [
        ["Sleep", "What happens when you sleep and how to get more of it", "sleep stages|circadian rhythm|sleep habits"],
        ["Strength training", "Building muscle and strength with resistance", "progressive overload|compound lifts|recovery"],
        ["Cardio and endurance", "Training the heart and lungs", "heart-rate zones|VO2 max|building a base"],
        ["Nutrition basics", "What food is made of and what the body needs", "macronutrients|energy balance|micronutrients"],
        ["Metabolism", "How the body turns food into energy", "basal metabolic rate|insulin|common myths"],
        ["Gut health", "The microbes in your digestive system and what they do", "the microbiome|fibre|fermented foods"],
        ["Mobility and posture", "Keeping joints and muscles moving well", "stretching|desk ergonomics|common imbalances"],
        ["Heart health", "How the heart works and what protects it", "blood pressure|cholesterol|risk factors"],
        ["Blood sugar and diabetes", "How the body regulates glucose, and what goes wrong", "insulin|type 1 vs type 2|prevention"],
        ["First aid", "What to do in the first minutes of an emergency", "CPR|bleeding and burns|when to call for help"],
        ["Ageing and longevity", "Why bodies age and what slows it down", "healthspan|what the evidence supports|habits that matter"],
        ["Reading health studies", "Judging whether a health claim is backed by good evidence", "study types|relative vs absolute risk|red flags"]
      ]],
      ["Mind", [
        ["Habits", "How routines form and how to change them", "cue, routine, reward|habit stacking|environment design"],
        ["Stress", "What stress does to the body and how to handle it", "the stress response|chronic stress|coping strategies"],
        ["Meditation and mindfulness", "Training attention and awareness", "breath practices|attention training|what studies show"],
        ["Cognitive biases", "Systematic errors in how people think", "confirmation bias|anchoring|availability"],
        ["Motivation", "What makes people start and keep going", "intrinsic vs extrinsic|self-determination theory|goal setting"],
        ["Focus and deep work", "Doing demanding work without distraction", "attention residue|time blocking|managing distractions"],
        ["Memory and learning", "How to learn so that it sticks", "spaced repetition|active recall|interleaving"],
        ["Emotional intelligence", "Recognizing and managing emotions, yours and other people's", "self-awareness|empathy|regulation"],
        ["Anxiety and depression", "The two most common mental health conditions", "symptoms|treatments|when to seek help"],
        ["Procrastination", "Why people delay and how to start anyway", "emotion regulation|starting small|deadlines"],
        ["Burnout", "Exhaustion from prolonged stress at work", "warning signs|causes|recovery"],
        ["Cognitive behavioural therapy", "A practical therapy that works on thoughts and behaviour", "thoughts, feelings and actions|cognitive distortions|thought records"],
        ["The science of happiness", "What research says makes a good life", "hedonic adaptation|relationships|meaning"],
        ["Dopamine and reward", "The brain chemistry behind wanting and motivation", "reward prediction|habits and cravings|common myths"]
      ]]
    ]
  },

  {
    id: "career",
    name: "Career and communication",
    short: "Career",
    hue: 225,
    hint: "career skills",
    plan: {
      core: "What separates people who do this well from the rest? Study two strong examples.",
      practice: "Practise it once for real: write the piece, record yourself, or rehearse with a friend.",
      edge: "Which mistakes do people usually make? Note the ones you make yourself.",
      build: "Produce one finished piece you could use at work, and ask someone for feedback on it."
    },
    groups: [
      ["Communication", [
        ["Clear writing", "Saying what you mean in fewer, plainer words", "plain words|structure|editing"],
        ["Public speaking", "Speaking to a room without losing it", "structure|delivery|handling nerves"],
        ["Storytelling", "Using narrative to make ideas stick", "story arcs|stakes|concrete detail"],
        ["Presentations", "Building slides that support what you say", "one idea per slide|visuals|rehearsal"],
        ["Giving and receiving feedback", "Helping people improve without bruising them", "specific and timely|situation, behaviour, impact|taking feedback well"],
        ["Active listening", "Hearing what someone means, and showing that you did", "paraphrasing|open questions|silence"],
        ["Difficult conversations", "Talking about hard things without a fight", "preparation|facts vs stories|finding shared goals"],
        ["Technical writing", "Explaining complex things to the people who need them", "knowing the audience|document types|examples"],
        ["Persuasion", "Changing minds honestly", "ethos, pathos, logos|reciprocity|social proof"],
        ["Running meetings", "Meetings that end with decisions", "agendas|decisions and owners|follow-up"],
        ["Asynchronous communication", "Working well across time zones without meetings", "written updates|response expectations|documentation"]
      ]],
      ["Career", [
        ["Job interviews", "Showing what you can do in an hour", "STAR answers|researching the company|questions to ask"],
        ["Technical interviews", "Solving problems out loud under time pressure", "thinking aloud|practice plans|common formats"],
        ["Resumes and portfolios", "Presenting your work so that it gets read", "impact statements|tailoring|portfolio pieces"],
        ["Salary negotiation", "Getting paid what the role is worth", "market data|anchoring|total compensation"],
        ["Networking", "Building professional relationships before you need them", "weak ties|giving first|following up"],
        ["Time management", "Deciding what gets your hours", "Eisenhower matrix|time blocking|saying no"],
        ["Mentorship", "Learning from people ahead of you, and helping those behind", "finding a mentor|asking good questions|being a mentor"],
        ["Leadership", "Getting a group to a shared goal", "setting direction|trust|leadership styles"],
        ["Critical thinking", "Judging claims by their reasoning and evidence", "arguments|logical fallacies|weighing evidence"],
        ["Mental models", "Thinking tools borrowed from many fields", "first principles|inversion|second-order thinking"],
        ["Career planning", "Choosing where to go next and how to get there", "skills inventory|career capital|a five-year sketch"],
        ["Remote work", "Doing good work away from the office", "routines|visibility|boundaries"]
      ]]
    ]
  }
];
