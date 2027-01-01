# Daily plan: 3 reels/day, 2027-01-02 to 2027-04-30

PostZen Free posts 10/month (auto). Everything else is posted by hand from the Reel Rundown artifact.
Quiz answers come from verify.py (executed), never typed by hand. Sources: quizzes.py, explainers.py, plan.py, vrender.py.

| Date | IST | ID | Mode | Format | Title |
|---|---|---|---|---|---|
| 2027-01-02 | 09:30 | v001 | manual | quiz | py: print(0.1 + 0.2 == 0.3) |
| 2027-01-02 | 13:30 | v002 | manual | quiz | js: console.log(0.1 + 0.2) |
| 2027-01-02 | 18:30 | r8 | auto | product/SQL | R8 · Your laptop, your file |
| 2027-01-03 | 09:30 | v003 | manual | quiz | sql: SELECT NULL = NULL; |
| 2027-01-03 | 13:30 | v004 | manual | quiz | py: print(round(2.5)) |
| 2027-01-03 | 19:30 | v005 | manual | explain | You retry a payment request and the customer gets charged twice. |
| 2027-01-04 | 09:30 | v006 | manual | explain | You added an index and the query still scans. Why? |
| 2027-01-04 | 13:30 | v007 | manual | quiz | js: console.log([] + {}) |
| 2027-01-04 | 19:30 | v008 | manual | explain | After an outage, good teams don't ask who. They ask how. |
| 2027-01-05 | 09:30 | q01 | auto | product/SQL | NOT IN returned zero rows. One NULL did it. |
| 2027-01-05 | 13:30 | v009 | manual | quiz | sql: SELECT 1 / 2; |
| 2027-01-05 | 19:30 | v010 | manual | explain | Your retries can take your own service down. |
| 2027-01-06 | 09:30 | v011 | manual | quiz | py: a = [1, 2, 3] ⏎ b = a ⏎ b.append(4) ⏎ print(a) |
| 2027-01-06 | 13:30 | v012 | manual | quiz | js: console.log(typeof null) |
| 2027-01-06 | 19:30 | v013 | manual | explain | Undo your last commit without losing the work. |
| 2027-01-07 | 09:30 | v014 | manual | explain | Senior engineers delete more code than you think. |
| 2027-01-07 | 13:30 | v015 | manual | quiz | sql: SELECT 'a' \|\| NULL; |
| 2027-01-07 | 19:30 | q02 | auto | product/SQL | Lineage 0.3.0 maps your hidden trigger writes. |
| 2027-01-08 | 09:30 | v016 | manual | explain | Some computers think time ends on January 19, 2038. |
| 2027-01-08 | 13:30 | v017 | manual | quiz | py: def f(x=[]): ⏎     x.append(1) ⏎     return x ⏎  ⏎ f() ⏎ print(f()) |
| 2027-01-08 | 19:30 | v018 | manual | explain | A composite index on A then B doesn't help a query on B. |
| 2027-01-09 | 09:30 | q03 | auto | product/SQL | Tenant 42 becomes 43 in your URL. No hack needed. |
| 2027-01-09 | 13:30 | v019 | manual | quiz | js: console.log(typeof NaN) |
| 2027-01-09 | 19:30 | v020 | manual | explain | Why keep calling a service that's already down? |
| 2027-01-10 | 09:30 | v021 | manual | quiz | sql: SELECT concat('a', NULL); |
| 2027-01-10 | 13:30 | v022 | manual | quiz | py: print(bool("False")) |
| 2027-01-10 | 19:30 | q04 | auto | product/SQL | sp_rename renamed the column. Your views didn't hear. |
| 2027-01-11 | 09:30 | v023 | manual | quiz | js: console.log(NaN === NaN) |
| 2027-01-11 | 13:30 | v024 | manual | quiz | sql: SELECT COUNT(*), COUNT(x) ⏎ FROM (VALUES (1), (NULL)) ⏎   AS t(x); |
| 2027-01-11 | 19:30 | v025 | manual | explain | SELECT star is slower than you think. |
| 2027-01-12 | 09:30 | q05 | auto | product/SQL | Your JOIN returned 4x the rows. Your SUM believed it. |
| 2027-01-12 | 13:30 | v026 | manual | quiz | py: print({True: 'a', 1: 'b'}) |
| 2027-01-12 | 19:30 | v027 | manual | explain | At big tech, big changes start with a document, not code. |
| 2027-01-13 | 09:30 | v028 | manual | explain | How does an API tell a million clients to slow down? |
| 2027-01-13 | 13:30 | v029 | manual | quiz | js: console.log([10, 9, 100].sort()) |
| 2027-01-13 | 19:30 | v030 | manual | explain | Find the exact commit that broke your build. |
| 2027-01-14 | 09:30 | v031 | manual | quiz | sql: SELECT 1 NOT IN (2, NULL); |
| 2027-01-14 | 13:30 | v032 | manual | quiz | py: print([] == False) |
| 2027-01-14 | 19:30 | q06 | auto | product/SQL | Your diff shows 400 changed lines. Three of them matter. |
| 2027-01-15 | 09:30 | v033 | manual | quiz | js: console.log("5" - 3) |
| 2027-01-15 | 13:30 | v034 | manual | quiz | sql: SELECT 1 IN (1, NULL); |
| 2027-01-15 | 19:30 | v035 | manual | explain | Junior engineers estimate the happy path. |
| 2027-01-16 | 09:30 | q07 | auto | product/SQL | Both columns are indexed. The JOIN still scans. |
| 2027-01-16 | 13:30 | v036 | manual | quiz | py: print(len("héllo")) |
| 2027-01-16 | 19:30 | v037 | manual | explain | IPv4 has only about 4.3 billion addresses. |
| 2027-01-17 | 09:30 | v038 | manual | explain | Two users buy the last ticket at the same time. |
| 2027-01-17 | 13:30 | v039 | manual | quiz | js: console.log("5" + 3) |
| 2027-01-17 | 19:30 | q08 | auto | product/SQL | Exit code 1: you just deleted something still in use. |
| 2027-01-18 | 09:30 | v040 | manual | explain | Add one cache server and almost every key moves. |
| 2027-01-18 | 13:30 | v041 | manual | quiz | sql: SELECT SUM(x) ⏎ FROM (VALUES (NULL::int)) ⏎   AS t(x); |
| 2027-01-18 | 19:30 | v042 | manual | explain | In PostgreSQL, readers don't block writers. How? |
| 2027-01-19 | 09:30 | q09 | auto | product/SQL | Query hangs at 0% CPU? It's not working, it's waiting. |
| 2027-01-19 | 13:30 | v043 | manual | quiz | py: print(len("héllo".encode())) |
| 2027-01-19 | 19:30 | v044 | manual | explain | How reliable does your service need to be? |
| 2027-01-20 | 09:30 | v045 | manual | quiz | js: console.log(3 > 2 > 1) |
| 2027-01-20 | 13:30 | v046 | manual | quiz | sql: SELECT round(2.5), ⏎        round(2.5::float8); |
| 2027-01-20 | 19:30 | v047 | manual | explain | The CAP theorem isn't pick any two. |
| 2027-01-21 | 09:30 | v048 | manual | explain | Deleted a branch? Your commits aren't gone. |
| 2027-01-21 | 13:30 | v049 | manual | quiz | py: print(sorted(["10", "9", "100"])) |
| 2027-01-21 | 19:30 | q10 | auto | product/SQL | 12,34,567. Your dashboard says 1,234,567. |
| 2027-01-22 | 09:30 | v050 | manual | explain | Half of debugging is reading the error message. |
| 2027-01-22 | 13:30 | v051 | manual | quiz | js: console.log(0 == "") |
| 2027-01-22 | 19:30 | v052 | manual | explain | Why does 0.1 plus 0.2 not equal 0.3? |
| 2027-01-23 | 09:30 | q11 | auto | product/SQL | Same query, 10x slower today, and you didn't change it. |
| 2027-01-23 | 13:30 | v053 | manual | quiz | sql: SELECT 0.1 + 0.2 = 0.3; |
| 2027-01-23 | 19:30 | v054 | manual | explain | Your page runs 101 queries. Here's why. |
| 2027-01-24 | 09:30 | v055 | manual | quiz | py: print("a" < "B") |
| 2027-01-24 | 13:30 | v056 | manual | quiz | js: console.log(null == undefined) |
| 2027-01-24 | 19:30 | q12 | auto | product/SQL | No database connection? You still get lineage, in 6 dialects. |
| 2027-01-25 | 09:30 | v057 | manual | quiz | sql: SELECT 0.1::float8 + 0.2::float8 ⏎      = 0.3::float8; |
| 2027-01-25 | 13:30 | v058 | manual | quiz | py: print(9 // -2) |
| 2027-01-25 | 19:30 | v059 | manual | explain | Your average latency is lying to you. |
| 2027-01-26 | 09:30 | q13 | auto | product/SQL | A varchar with no length stores 1 character. Yours too. |
| 2027-01-26 | 13:30 | v060 | manual | quiz | js: console.log([] == false) |
| 2027-01-26 | 19:30 | v061 | manual | explain | A deadlock takes just two transactions. |
| 2027-01-27 | 09:30 | v062 | manual | explain | Want faster code reviews? Send smaller pull requests. |
| 2027-01-27 | 13:30 | v063 | manual | quiz | sql: SELECT length('abc  '::char(5)); |
| 2027-01-27 | 19:30 | v064 | manual | explain | The queue is full. Now what? |
| 2027-01-28 | 09:30 | v065 | manual | quiz | py: print(-7 % 3) |
| 2027-01-28 | 13:30 | v066 | manual | quiz | js: console.log(!![]) |
| 2027-01-28 | 19:30 | q14 | auto | product/SQL | Prod schema changed at 2am. Nobody reviewed it. Did you? |
| 2027-01-29 | 09:30 | v067 | manual | quiz | sql: SELECT '2027-02-29'::date; |
| 2027-01-29 | 13:30 | v068 | manual | quiz | py: print(2 ** 3 ** 2) |
| 2027-01-29 | 19:30 | v069 | manual | explain | Stop pushing commits called fix. |
| 2027-01-30 | 09:30 | q15 | auto | product/SQL | SELECT 1/2 returns 0. Your percentages are wrong. |
| 2027-01-30 | 13:30 | v070 | manual | quiz | js: console.log(Math.max()) |
| 2027-01-30 | 19:30 | v071 | manual | explain | The engineer who writes things down gets promoted. |
| 2027-01-31 | 09:30 | v072 | manual | explain | Could two random UUIDs ever collide? |
| 2027-01-31 | 13:30 | v073 | manual | quiz | sql: SELECT DATE '2027-01-31' ⏎      + INTERVAL '1 month'; |
| 2027-01-31 | 19:30 | q16 | auto | product/SQL | Find tables nobody uses in your SQL Server. One command. |
| 2027-02-01 | 09:30 | v074 | manual | explain | Soft deletes look safe. They bite back. |
| 2027-02-01 | 13:30 | v075 | manual | quiz | py: print(3 > 2 > 1) |
| 2027-02-01 | 19:30 | v076 | manual | explain | One cache key expires and ten thousand requests hit the database at once. |
| 2027-02-02 | 09:30 | q17 | auto | product/SQL | 'Ann' + NULL is NULL, not 'Ann'. Check your names. |
| 2027-02-02 | 13:30 | v077 | manual | quiz | js: console.log(parseInt(0.0000005)) |
| 2027-02-02 | 19:30 | v078 | manual | explain | Never store money as a float. |
| 2027-02-03 | 09:30 | q18 | auto | product/SQL | Rename one column. 7 objects break. Know which first. |
| 2027-02-03 | 13:30 | v079 | manual | quiz | sql: SELECT DATE '2027-03-01' ⏎      - DATE '2027-02-01'; |
| 2027-02-03 | 19:30 | v080 | manual | explain | Many big teams merge to main every day. |
| 2027-02-04 | 09:30 | q19 | auto | product/SQL | 2 customers, 1 cache key: you served the wrong chart. |
| 2027-02-04 | 13:30 | v081 | manual | quiz | py: t = (1) ⏎ print(type(t).__name__) |
| 2027-02-04 | 19:30 | v082 | manual | explain | Why is cache invalidation called one of the hard problems? |
| 2027-02-05 | 09:30 | v083 | manual | quiz | js: console.log(parseInt("42px")) |
| 2027-02-05 | 13:30 | v084 | manual | quiz | sql: SELECT LEAST(1, NULL, 3); |
| 2027-02-05 | 19:30 | v085 | manual | explain | Who changed this line, and why? |
| 2027-02-06 | 09:30 | q20 | auto | product/SQL | WHERE YEAR(OrderDate) = 2026 skips your index. |
| 2027-02-06 | 13:30 | v086 | manual | quiz | py: a = [[0] * 2] * 2 ⏎ a[0][0] = 1 ⏎ print(a) |
| 2027-02-06 | 19:30 | v087 | manual | explain | Explain your bug to a rubber duck. |
| 2027-02-07 | 09:30 | v088 | manual | explain | Is a kilobyte 1,000 bytes or 1,024? |
| 2027-02-07 | 13:30 | v089 | manual | quiz | js: console.log(Number("42px")) |
| 2027-02-07 | 19:30 | v090 | manual | explain | Store timestamps in UTC. |
| 2027-02-08 | 09:30 | q21 | auto | product/SQL | Before you drop 1 column, GitQL warns you. |
| 2027-02-08 | 13:30 | v091 | manual | quiz | sql: SELECT 10 / NULLIF(0, 0); |
| 2027-02-08 | 19:30 | v092 | manual | explain | Big teams don't deploy to everyone at once. |
| 2027-02-09 | 09:30 | v093 | manual | quiz | py: d = {} ⏎ d[[1]] = 2 |
| 2027-02-09 | 13:30 | v094 | manual | quiz | js: console.log(["1", "2", "3"].map(parseInt)) |
| 2027-02-09 | 19:30 | v095 | manual | explain | Don't guess why a query is slow. |
| 2027-02-10 | 09:30 | q22 | auto | product/SQL | COUNT(email) said 900. You have 1,000 customers. |
| 2027-02-10 | 13:30 | v096 | manual | quiz | sql: SELECT 2 ^ 3 ^ 2; |
| 2027-02-10 | 19:30 | v097 | manual | explain | Why do some big tech companies keep code in one repository? |
| 2027-02-11 | 09:30 | q23 | auto | product/SQL | AI wrote your migration in 30 seconds. It never checked what breaks. |
| 2027-02-11 | 13:30 | v098 | manual | quiz | py: print("5" + 3) |
| 2027-02-11 | 19:30 | v099 | manual | explain | Big teams ship code that's switched off. |
| 2027-02-12 | 09:30 | v100 | manual | explain | Work on two branches at once without stashing. |
| 2027-02-12 | 13:30 | v101 | manual | quiz | js: console.log([1, 2, 3] + [4]) |
| 2027-02-12 | 19:30 | v102 | manual | explain | Make it work, make it right, make it fast. |
| 2027-02-13 | 09:30 | q24 | auto | product/SQL | Add 1 column. SELECT * in your view still won't show it. |
| 2027-02-13 | 13:30 | v103 | manual | quiz | sql: SELECT 5 / 2 * 2; |
| 2027-02-13 | 19:30 | v104 | manual | explain | Some latency numbers every engineer should know. |
| 2027-02-14 | 09:30 | v105 | manual | quiz | py: print(True + True) |
| 2027-02-14 | 13:30 | v106 | manual | quiz | js: console.log([, ,].length) |
| 2027-02-14 | 19:30 | v107 | manual | explain | Too many connections can take a database down. |
| 2027-02-15 | 09:30 | q25 | auto | product/SQL | Building dashboards in-house? Charts aren't what costs you. |
| 2027-02-15 | 13:30 | v108 | manual | quiz | sql: SELECT -7 % 3; |
| 2027-02-15 | 19:30 | v109 | manual | explain | Run two versions and flip one switch. |
| 2027-02-16 | 09:30 | v110 | manual | explain | ORDER BY random is fine on small tables and slow on big ones. |
| 2027-02-16 | 13:30 | v111 | manual | quiz | py: print(sum([0.1] * 10) == 1) |
| 2027-02-16 | 19:30 | v112 | manual | explain | On-call shouldn't mean no sleep. |
| 2027-02-17 | 09:30 | q26 | auto | product/SQL | BETWEEN missed 1 full day of your orders. The 31st. |
| 2027-02-17 | 13:30 | v113 | manual | quiz | js: console.log(9007199254740992 === ⏎   9007199254740993) |
| 2027-02-17 | 19:30 | v114 | manual | explain | How do you drop a column without downtime? |
| 2027-02-18 | 09:30 | q27 | auto | product/SQL | Who added this index? 1 command shows you, not Slack. |
| 2027-02-18 | 13:30 | v115 | manual | quiz | sql: SELECT 'abc' LIKE 'ABC'; |
| 2027-02-18 | 19:30 | v116 | manual | explain | If you must force push, don't use plain force. |
| 2027-02-19 | 09:30 | v117 | manual | quiz | py: print(f"{0.1 + 0.2:.2f}") |
| 2027-02-19 | 13:30 | v118 | manual | quiz | js: console.log((0.1 * 3).toFixed(2)) |
| 2027-02-19 | 19:30 | v119 | manual | explain | Naming things is genuinely hard. |
| 2027-02-20 | 09:30 | v120 | manual | explain | Light is too slow for the internet. |
| 2027-02-20 | 13:30 | q28 | manual | product/SQL | 200,000 objects. One scan. Bounded time. |
| 2027-02-20 | 19:30 | v121 | manual | explain | Where do NULLs go when you sort? |
| 2027-02-21 | 09:30 | v122 | manual | explain | Your health check says 200 OK while users see errors. |
| 2027-02-21 | 13:30 | v123 | manual | quiz | sql: SELECT (ARRAY[1, 2, 3])[0]; |
| 2027-02-21 | 19:30 | v124 | manual | explain | Why is COUNT star slow on a big PostgreSQL table? |
| 2027-02-22 | 09:30 | v125 | manual | quiz | py: x = [1, 2, 3] ⏎ for i in x: ⏎     x.remove(i) ⏎ print(x) |
| 2027-02-22 | 13:30 | q29 | manual | product/SQL | NOLOCK counted your rows twice. Still want it fast? |
| 2027-02-22 | 19:30 | v126 | manual | explain | What do senior engineers look for in code review? |
| 2027-02-23 | 09:30 | v127 | manual | quiz | js: console.log(1 / 0) |
| 2027-02-23 | 13:30 | v128 | manual | quiz | sql: SELECT array_length( ⏎   ARRAY[]::int[], 1); |
| 2027-02-23 | 19:30 | v129 | manual | explain | One database can't handle all the reads. |
| 2027-02-24 | 09:30 | v130 | manual | explain | Stash only one file. |
| 2027-02-24 | 13:30 | q30 | manual | product/SQL | Send the dashboard every Monday, without writing a cron. |
| 2027-02-24 | 19:30 | v131 | manual | explain | A log line that says error is useless. |
| 2027-02-25 | 09:30 | v132 | manual | explain | Why do computers count time from 1970? |
| 2027-02-25 | 13:30 | v133 | manual | quiz | py: print(all([])) |
| 2027-02-25 | 19:30 | v134 | manual | explain | One migration can lock your busiest table. |
| 2027-02-26 | 09:30 | v135 | manual | quiz | js: console.log(Object.is(-0, 0)) |
| 2027-02-26 | 13:30 | q31 | manual | product/SQL | ISNULL cut your text to two characters. |
| 2027-02-26 | 19:30 | v136 | manual | explain | Your table is too big for one server. |
| 2027-02-27 | 09:30 | v137 | manual | quiz | sql: SELECT COUNT(DISTINCT x) ⏎ FROM (VALUES (1), (1), (NULL)) ⏎   AS t(x); |
| 2027-02-27 | 13:30 | q32 | manual | product/SQL | Lineage now has an app. Free tier included. |
| 2027-02-27 | 19:30 | v138 | manual | explain | Should that go in a JSON column? |
| 2027-02-28 | 09:30 | v139 | manual | quiz | py: print(None == False) |
| 2027-02-28 | 13:30 | v140 | manual | quiz | js: const a = [1, 2, 3] ⏎ a.length = 0 ⏎ console.log(a) |
| 2027-02-28 | 19:30 | v141 | manual | explain | Tech debt isn't always bad. It's a loan. |
| 2027-03-01 | 09:30 | v142 | manual | explain | What data structure answers: maybe, or definitely not? |
| 2027-03-01 | 13:30 | q33 | manual | product/SQL | NULL = NULL isn't true. Your join just lost 2 rows. |
| 2027-03-01 | 19:30 | v143 | manual | explain | Find when a string was added or removed anywhere in history. |
| 2027-03-02 | 09:30 | v144 | manual | explain | A test that can't fail proves nothing. |
| 2027-03-02 | 13:30 | v145 | manual | quiz | sql: SELECT FALSE AND NULL; |
| 2027-03-02 | 19:30 | v146 | manual | explain | How many bytes is one character? |
| 2027-03-03 | 09:30 | q34 | auto | product/SQL | Oracle schema diff. No Instant Client install. |
| 2027-03-03 | 13:30 | v147 | manual | quiz | py: print(bool("0")) |
| 2027-03-03 | 19:30 | v148 | manual | explain | What if the database enforced tenant isolation for you? |
| 2027-03-04 | 09:30 | v149 | manual | quiz | js: console.log(0 ?? "default") |
| 2027-03-04 | 13:30 | v150 | manual | quiz | sql: SELECT TRUE AND NULL; |
| 2027-03-04 | 19:30 | v151 | manual | explain | How does a database survive a crash mid-write? |
| 2027-03-05 | 09:30 | q35 | auto | product/SQL | Who earns commission? 1 HAVING clause you never documented. |
| 2027-03-05 | 13:30 | v152 | manual | quiz | py: print(len(set("mississippi"))) |
| 2027-03-05 | 19:30 | v153 | manual | explain | A backup you've never restored is a hope, not a backup. |
| 2027-03-06 | 09:30 | q36 | auto | product/SQL | ORDER BY in your view? SQL Server won't keep it. |
| 2027-03-06 | 13:30 | v154 | manual | quiz | js: console.log(0 \|\| "default") |
| 2027-03-06 | 19:30 | v155 | manual | explain | At 3 a.m., nobody remembers the fix. |
| 2027-03-07 | 09:30 | v156 | manual | explain | Some systems store every change, not just the current state. |
| 2027-03-07 | 13:30 | v157 | manual | quiz | sql: SELECT 2147483647 + 1; |
| 2027-03-07 | 19:30 | v158 | manual | explain | Why is your git clone so big? |
| 2027-03-08 | 09:30 | q37 | auto | product/SQL | Describe your dashboard in 1 sentence. Edit the draft. |
| 2027-03-08 | 13:30 | v159 | manual | quiz | py: print("Hello"[1:100]) |
| 2027-03-08 | 19:30 | v160 | manual | explain | 100 percent test coverage doesn't mean no bugs. |
| 2027-03-09 | 09:30 | v161 | manual | quiz | js: console.log("b" + "a" + +"a" + "a") |
| 2027-03-09 | 13:30 | v162 | manual | quiz | sql: SELECT '1' + 1; |
| 2027-03-09 | 19:30 | v163 | manual | explain | What's the difference between three nines and four nines? |
| 2027-03-10 | 09:30 | q38 | auto | product/SQL | sp_depends is deprecated. Here's what replaced it. |
| 2027-03-10 | 13:30 | v164 | manual | quiz | py: print([1, 2, 3][5]) |
| 2027-03-10 | 19:30 | v165 | manual | explain | Why are analytics databases so fast at sums? |
| 2027-03-11 | 09:30 | v166 | manual | explain | Stream every database change without touching app code. |
| 2027-03-11 | 13:30 | v167 | manual | quiz | js: console.log(typeof typeof 1) |
| 2027-03-11 | 19:30 | v168 | manual | explain | Should email be the primary key? |
| 2027-03-12 | 09:30 | q39 | auto | product/SQL | 3 databases, 1 map. No more guessing cross-database calls. |
| 2027-03-12 | 13:30 | v169 | manual | quiz | sql: SELECT 'abc'::varchar(2); |
| 2027-03-12 | 19:30 | v170 | manual | explain | Some teams break production on purpose. |
| 2027-03-13 | 09:30 | v171 | manual | quiz | py: print(isinstance(True, int)) |
| 2027-03-13 | 13:30 | v172 | manual | quiz | js: for (var i = 0; i < 3; i++) ⏎   setTimeout(() => console.log(i)) |
| 2027-03-13 | 19:30 | v173 | manual | explain | Save to the database and publish an event. What if one fails? |
| 2027-03-14 | 09:30 | q40 | auto | product/SQL | Branch your schema like code. 0 hand-written migration scripts. |
| 2027-03-14 | 13:30 | v174 | manual | quiz | sql: CREATE TEMP TABLE t ⏎   (v varchar(2)); ⏎ INSERT INTO t VALUES ('abc'); |
| 2027-03-14 | 19:30 | v175 | manual | explain | Forgot sudo? Don't retype the command. |
| 2027-03-15 | 09:30 | q41 | auto | product/SQL | DISTINCT hid your duplicates. Your SUM is still 2x wrong. |
| 2027-03-15 | 13:30 | v176 | manual | quiz | py: a = 1, 2, 3 ⏎ print(type(a).__name__) |
| 2027-03-15 | 19:30 | v177 | manual | explain | The most underrated skill for any engineer: SQL. |
| 2027-03-16 | 09:30 | v178 | manual | explain | Base64 makes your data a third bigger. |
| 2027-03-16 | 13:30 | v179 | manual | quiz | js: for (let i = 0; i < 3; i++) ⏎   setTimeout(() => console.log(i)) |
| 2027-03-16 | 19:30 | v180 | manual | explain | LIKE with a leading wildcard can't use a normal index. |
| 2027-03-17 | 09:30 | q42 | auto | product/SQL | Server names in your lineage file? Not unless you ask. |
| 2027-03-17 | 13:30 | v181 | manual | quiz | sql: SELECT substring('noesis' ⏎   FROM 0 FOR 3); |
| 2027-03-17 | 19:30 | v182 | manual | explain | Exactly-once delivery is mostly a myth. |
| 2027-03-18 | 09:30 | v183 | manual | quiz | py: print(float("nan") == float("nan")) |
| 2027-03-18 | 13:30 | v184 | manual | quiz | js: console.log("10" > "9") |
| 2027-03-18 | 19:30 | v185 | manual | explain | TRUNCATE or DELETE? |
| 2027-03-19 | 09:30 | q43 | auto | product/SQL | Your procs don't write this table. It still changes. |
| 2027-03-19 | 13:30 | v186 | manual | quiz | sql: SELECT EXTRACT(DOW FROM ⏎   DATE '2027-01-03'); |
| 2027-03-19 | 19:30 | v187 | manual | explain | Big launches often run in secret first. |
| 2027-03-20 | 09:30 | v188 | manual | explain | Why does every big API paginate? |
| 2027-03-20 | 13:30 | v189 | manual | quiz | py: print(10 / 5) |
| 2027-03-20 | 19:30 | v190 | manual | explain | Port already in use? Find out what's using it. |
| 2027-03-21 | 09:30 | v191 | manual | quiz | js: console.log(10 > "9") |
| 2027-03-21 | 13:30 | q44 | manual | product/SQL | Claude writes your embed token route. You review 1 file. |
| 2027-03-21 | 19:30 | v192 | manual | explain | How you ask for help decides how fast you get it. |
| 2027-03-22 | 09:30 | v193 | manual | quiz | sql: SELECT CASE WHEN NULL ⏎   THEN 'a' ELSE 'b' END; |
| 2027-03-22 | 13:30 | q45 | manual | product/SQL | Dynamic SQL is 1 blind spot no static tool sees. Not even ours. |
| 2027-03-22 | 19:30 | v194 | manual | explain | MD5 is broken, so why is it still everywhere? |
| 2027-03-23 | 09:30 | v195 | manual | quiz | py: print(7 / 2, 7 // 2) |
| 2027-03-23 | 13:30 | v196 | manual | quiz | js: console.log([NaN].indexOf(NaN)) |
| 2027-03-23 | 19:30 | v197 | manual | explain | In many companies the real business rules live in stored procedures. |
| 2027-03-24 | 09:30 | v198 | manual | explain | Every network call needs a timeout. |
| 2027-03-24 | 13:30 | q46 | manual | product/SQL | Nothing runs until you type apply. |
| 2027-03-24 | 19:30 | v199 | manual | explain | It worked in staging. Then production broke. |
| 2027-03-25 | 09:30 | v200 | manual | explain | How do servers agree on a leader? |
| 2027-03-25 | 13:30 | v201 | manual | quiz | sql: SELECT NULL IS DISTINCT ⏎   FROM NULL; |
| 2027-03-25 | 19:30 | v202 | manual | explain | Stop pasting JSON into websites to read it. |
| 2027-03-26 | 09:30 | v203 | manual | quiz | py: x = "abc" ⏎ x[0] = "z" |
| 2027-03-26 | 13:30 | q47 | manual | product/SQL | Never trust 'unused' stats after a restart. Yours reset Tuesday. |
| 2027-03-26 | 19:30 | v204 | manual | explain | Copy-paste once is fine. The third time, refactor. |
| 2027-03-27 | 09:30 | v205 | manual | quiz | js: console.log([NaN].includes(NaN)) |
| 2027-03-27 | 13:30 | v206 | manual | quiz | sql: SELECT EXISTS (SELECT NULL); |
| 2027-03-27 | 19:30 | v207 | manual | explain | UUID or auto-increment for primary keys? |
| 2027-03-28 | 09:30 | v208 | manual | explain | Why do big companies keep teams small? |
| 2027-03-28 | 13:30 | q48 | manual | product/SQL | Open your lineage map with 0 network access. Still works. |
| 2027-03-28 | 19:30 | v209 | manual | explain | Logs, metrics or traces: which do you need? |
| 2027-03-29 | 09:30 | v210 | manual | explain | Rerun a command every two seconds without a loop. |
| 2027-03-29 | 13:30 | v211 | manual | quiz | py: print("a,b,,c".split(",")) |
| 2027-03-29 | 19:30 | v212 | manual | explain | The fastest way to get better: read other people's code. |
| 2027-03-30 | 09:30 | v213 | manual | quiz | js: console.log(JSON.stringify( ⏎   { a: undefined, b: 1 })) |
| 2027-03-30 | 13:30 | q49 | manual | product/SQL | OR in your JOIN turned 1 seek into a scan. |
| 2027-03-30 | 19:30 | v214 | manual | explain | Why is the first request to a serverless function slow? |
| 2027-03-31 | 09:30 | v215 | manual | quiz | sql: SELECT 2 = ANY('{1,NULL}'::int[]); |
| 2027-03-31 | 13:30 | q50 | manual | product/SQL | Every embeddable dataset needs 1 column. No exceptions. |
| 2027-03-31 | 19:30 | v216 | manual | explain | You build it, you run it. |
| 2027-04-01 | 09:30 | v217 | manual | quiz | py: print(" a  b ".split()) |
| 2027-04-01 | 13:30 | v218 | manual | quiz | js: console.log(JSON.stringify([undefined])) |
| 2027-04-01 | 19:30 | v219 | manual | explain | Your rate limiter works on one server and fails on ten. |
| 2027-04-02 | 09:30 | q51 | auto | product/SQL | Inherited a database nobody documented? Start here. |
| 2027-04-02 | 13:30 | v220 | manual | quiz | sql: SELECT 'NaN'::float8 ⏎      = 'NaN'::float8; |
| 2027-04-02 | 19:30 | v221 | manual | explain | Search a codebase faster than grep. |
| 2027-04-03 | 09:30 | v222 | manual | explain | Why does a big site load fast on the other side of the world? |
| 2027-04-03 | 13:30 | v223 | manual | quiz | py: print(list(zip([1, 2, 3], "ab"))) |
| 2027-04-03 | 19:30 | v224 | manual | explain | Six months later: why did we choose this database? |
| 2027-04-04 | 09:30 | q52 | auto | product/SQL | 2 statuses you should never ignore: partial and failed. |
| 2027-04-04 | 13:30 | v225 | manual | quiz | js: console.log(new Date(2027, 1, 31) ⏎   .getDate()) |
| 2027-04-04 | 19:30 | v226 | manual | explain | Before HTTPS sends your data, it does a handshake. |
| 2027-04-05 | 09:30 | v227 | manual | quiz | sql: SELECT 1 WHERE NULL; |
| 2027-04-05 | 13:30 | v228 | manual | quiz | py: print(1_000_000 + 1) |
| 2027-04-05 | 19:30 | v229 | manual | explain | It's always DNS. Why? |
| 2027-04-06 | 09:30 | q53 | auto | product/SQL | Never send us your schema history. It stays in your Git repo. |
| 2027-04-06 | 13:30 | v230 | manual | quiz | js: console.log(Math.round(-2.5)) |
| 2027-04-06 | 19:30 | v231 | manual | explain | Done means deployed, not merged. |
| 2027-04-07 | 09:30 | q54 | auto | product/SQL | This procedure is WITH ENCRYPTION. Nobody can read it. |
| 2027-04-07 | 13:30 | v232 | manual | quiz | sql: SELECT 10 / 3::numeric; |
| 2027-04-07 | 19:30 | v233 | manual | explain | Polling every second, or a websocket? |
| 2027-04-08 | 09:30 | v234 | manual | explain | Most teams should start with a monolith. |
| 2027-04-08 | 13:30 | v235 | manual | quiz | py: print(0o10 + 0x10) |
| 2027-04-08 | 19:30 | v236 | manual | explain | What's your team's bus factor? |
| 2027-04-09 | 09:30 | q55 | auto | product/SQL | Stop guessing where report numbers come from. Trace 1 column up. |
| 2027-04-09 | 13:30 | v237 | manual | quiz | js: console.log(Math.round(2.5)) |
| 2027-04-09 | 19:30 | v238 | manual | explain | Round robin load balancing ignores how busy a server is. |
| 2027-04-10 | 09:30 | v239 | manual | quiz | sql: SELECT COALESCE(NULL, 0) + 1; |
| 2027-04-10 | 13:30 | v240 | manual | quiz | py: print(int("1e3")) |
| 2027-04-10 | 19:30 | v241 | manual | explain | Are environment variables a safe place for secrets? |
| 2027-04-11 | 09:30 | q56 | auto | product/SQL | 6 databases, read-only by default. Writes never persist. |
| 2027-04-11 | 13:30 | v242 | manual | quiz | js: console.log("abc".at(-1)) |
| 2027-04-11 | 19:30 | v243 | manual | explain | During a big outage, one person runs the call. |
| 2027-04-12 | 09:30 | v244 | manual | explain | Your password hash should be slow on purpose. |
| 2027-04-12 | 13:30 | v245 | manual | quiz | sql: SELECT AVG(x)::int ⏎ FROM (VALUES (1), (2), (NULL)) ⏎   AS t(x); |
| 2027-04-12 | 19:30 | v246 | manual | explain | Here's the catch with JWTs: you can't easily revoke them. |
| 2027-04-13 | 09:30 | q57 | auto | product/SQL | Six SQL red flags you can spot in seconds. |
| 2027-04-13 | 13:30 | v247 | manual | quiz | py: fs = [lambda: i for i in range(3)] ⏎ print([f() for f in fs]) |
| 2027-04-13 | 19:30 | v248 | manual | explain | How do you know a team ships well? |
| 2027-04-14 | 09:30 | v249 | manual | quiz | js: console.log(typeof class {}) |
| 2027-04-14 | 13:30 | v250 | manual | quiz | sql: SELECT 7 / 0; |
| 2027-04-14 | 19:30 | v251 | manual | quiz | py: print(-0.0 == 0.0) |
| 2027-04-15 | 09:30 | q58 | auto | product/SQL | Got a dbt project? You get lineage for it too, free. |
| 2027-04-15 | 13:30 | v252 | manual | quiz | js: console.log(+[]) |
| 2027-04-15 | 19:30 | v253 | manual | quiz | sql: SELECT 7 / 0.0::float8; |
| 2027-04-16 | 09:30 | q59 | auto | product/SQL | Same commands on 4 databases. Learn 1 tool, not 4. |
| 2027-04-16 | 13:30 | v254 | manual | quiz | py: print(round(0.125, 2)) |
| 2027-04-16 | 19:30 | v255 | manual | quiz | js: console.log("" \|\| null \|\| 0) |
| 2027-04-17 | 09:30 | v256 | manual | quiz | sql: SELECT 'a' = 'a '; |
| 2027-04-17 | 13:30 | v257 | manual | quiz | py: print(2 ** 0.5 * 2 ** 0.5 == 2) |
| 2027-04-17 | 19:30 | v258 | manual | quiz | js: let x = 1 ⏎ { let x = 2 } ⏎ console.log(x) |
| 2027-04-18 | 09:30 | q60 | auto | product/SQL | Edit 1 PostgreSQL trigger function. You just changed 50 tables. |
| 2027-04-18 | 13:30 | v259 | manual | quiz | sql: SELECT 3 BETWEEN 5 AND 1; |
| 2027-04-18 | 19:30 | v260 | manual | quiz | py: print("10" > "9") |
| 2027-04-19 | 09:30 | v261 | manual | quiz | js: console.log(Boolean("false")) |
| 2027-04-19 | 13:30 | v262 | manual | quiz | sql: SELECT upper(NULL) IS NULL; |
| 2027-04-19 | 19:30 | v263 | manual | quiz | py: print(max([], default=0)) |
| 2027-04-20 | 09:30 | v264 | manual | quiz | js: console.log([1, 2, 3] ⏎   .map(n => { n * 2 })) |
| 2027-04-20 | 13:30 | q61 | manual | product/SQL | A logo isn't white-label. 3 things your customers actually notice. |
| 2027-04-20 | 19:30 | v265 | manual | quiz | sql: SELECT '2027-03-14'::date ⏎   = '14/03/2027'::date; |
| 2027-04-21 | 09:30 | v266 | manual | quiz | py: print(int(-3.9)) |
| 2027-04-21 | 13:30 | v267 | manual | quiz | js: console.log(new Set([1, "1", 1]).size) |
| 2027-04-21 | 19:30 | v268 | manual | quiz | sql: SELECT 0.5::int, 1.5::int; |
| 2027-04-22 | 09:30 | v269 | manual | quiz | py: print("abc".find("z")) |
| 2027-04-22 | 13:30 | q62 | manual | product/SQL | We compared 4 open-source lineage tools. Including ours. |
| 2027-04-22 | 19:30 | v270 | manual | quiz | js: console.log(0.1 + 0.7) |
| 2027-04-23 | 09:30 | v271 | manual | quiz | py: x = 10 ⏎ def f(): ⏎     x += 1 ⏎ f() |
| 2027-04-23 | 13:30 | q63 | manual | product/SQL | 1 open transaction blocked your whole app. |
| 2027-04-23 | 19:30 | v272 | manual | quiz | js: console.log(1) ⏎ setTimeout(() => console.log(2)) ⏎ Promise.resolve() ⏎   .then(() => console.log(3)) ⏎ console.log(4) |
| 2027-04-24 | 09:30 | v273 | manual | quiz | py: print([1, 2] * 2) |
| 2027-04-24 | 13:30 | v274 | manual | quiz | js: console.log(2 ** 53 + 1) |
| 2027-04-24 | 19:30 | v275 | manual | quiz | py: print(list(range(10, 0, -3))) |
| 2027-04-25 | 09:30 | v276 | manual | quiz | js: console.log(typeof [] ⏎   === typeof {}) |
| 2027-04-25 | 13:30 | q64 | manual | product/SQL | Undo 1 schema change without writing the rollback yourself. |
| 2027-04-25 | 19:30 | v277 | manual | quiz | py: print("".join(sorted("banana"))) |
| 2027-04-26 | 09:30 | v278 | manual | quiz | js: console.log([1, 2, 3].join()) |
| 2027-04-26 | 13:30 | v279 | manual | quiz | py: a = {1, 2, 3} ⏎ b = {3, 4} ⏎ print(a & b) |
| 2027-04-26 | 19:30 | v280 | manual | quiz | js: console.log([3, 20, 100] ⏎   .sort((a, b) => a - b)) |
| 2027-04-27 | 09:30 | v281 | manual | quiz | py: print("Python"[::-1]) |
| 2027-04-27 | 13:30 | q65 | manual | product/SQL | It uploads nothing. Don't trust us, check the 1 command that can. |
| 2027-04-27 | 19:30 | v282 | manual | quiz | js: console.log(null + 1) |
| 2027-04-28 | 09:30 | v283 | manual | quiz | py: print(1 if [] else 2) |
| 2027-04-28 | 13:30 | v284 | manual | quiz | js: console.log(undefined + 1) |
| 2027-04-28 | 19:30 | v285 | manual | quiz | py: d = {'a': 1} ⏎ print(d.get('b', 0)) |
| 2027-04-29 | 09:30 | v286 | manual | quiz | js: console.log("3" * "4") |
| 2027-04-29 | 13:30 | q66 | manual | product/SQL | Customer dashboards inside your SaaS. Start free. |
| 2027-04-29 | 19:30 | v287 | manual | quiz | py: print(type(1 / 1).__name__) |
| 2027-04-30 | 09:30 | v288 | manual | quiz | js: console.log([..."hello"].length) |
| 2027-04-30 | 13:30 | v289 | manual | quiz | py: print(len([[]])) |
| 2027-04-30 | 19:30 | v290 | manual | quiz | py: print(round(1.005, 2)) |
