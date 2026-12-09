# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-08 · While the site launches free first, no /account/ page, route, content file or link may exist: the build check's free_first_entry_points removes them and fails the version, so a refunds/account CTA points at /contact/ (an — why: The owner asked for a real /account/ page and QA blocked three rounds on a refunds CTA targeting the unconfigured /account/; the platform's free-first rule refuses the route, so the CTA promise, not the route, is what gets fixed. (from run_fc78ee30-aca)
- 2026-12-07 · 手机（390）上已读入状态的次序必须是：文件行 → 结果卡（读数、波形、Play/Pause、唯一一颗琥珀 Export WAV）→ 一个折叠的 Settings 收纳方向芯片与三根滑轨。不要把滑轨摆在结果卡之前。 — why: 首屏草稿把三根滑轨放在结果卡前面，手机上主按钮被推到 1083px、低于首屏；平台规则要求工具主操作在 390 宽的首屏上半部。 (from run_a38010e0-213-design)

## Product decisions
- 2026-12-09 · The owner's /account/ page request (current plan, cancel, refund entry, sign-in when signed out) is declined, not built: the approved plan fixes the page set at seven routes with no /account/ route, page entry or content — why: prd.md:13-14 and done-criteria A1 say it outright; lib/site-config.json freeFirstLaunch is accounts_missing (google_sign_in deferred); the refunds CTAs already point at /contact/ and /pricing/, and the site has no /account reference in app/, components/, conte (from run_9e665281-622)
- 2026-12-08 · The site's own client event tracking is components/site/EventBeacon.tsx (mounted once in components/site/SiteChrome.tsx), sending {name, props} as JSON to the same-origin /api/_site/event via navigator.sendBeacon (fetch  — why: Before this run the source had no client beacon, so production visits and the funnel showed zero; the Worker already stores these events. (from run_b204a3d9-209)
- 2026-12-08 · 首页四张已测图片各自绑定自己的节：room-at-night 作首屏通栏照片带（hero-subject），cassette-j-card→what-slowed-and-reverb-means，phone-filming-at-night→four-versions（整幅出血），earbuds-on-the-commute→formats-and-limits。不要再回到“一张图 + 973 词连续正文”。 — why: 上一轮 QA 的 route-1:text-run/route-1:page-order 未结项就是这条；修法是给每节一个可停留的锚点（图/表/标题行），不是删字。 (from run_c903d83f-9e1-design)
- 2026-12-08 · 首页在 390 宽上的次序固定为：h1 → 控制台 → 导语 → 一个文字链接；工具内部为 投放井/文件行 → 主按钮 → 结果卡 → 一行折叠的 Settings。导语只出现一次，靠 flex order 排到工具之后。 — why: draft-render 1 的 390 首屏测得：导语排在工具上方时 Choose file 起点在 545px，落在 844px 屏的下半部，违反“主操作在手机首屏上半部”；改序后回到 260px 附近。 (from run_c903d83f-9e1-design)
- 2026-12-07 · 首页首屏是整幅石油青（#1a5a6a）色场 + 一块更暗的控制台卡片（#0b2a32），卡片底边压住一条暗房间照片带 44px；卡片下方是「抬升的室内声」方向，标题 Instrument Serif、正文 Karla。 — why: 竞品 Guitar Tool Hub / Slowed Studio 都是白底极简（截图 8、12），SongUp 是深色+广告侧栏；暗场里一台被打亮的工具是本站在品类里唯一不撞的外观，且照片融进版面而不是孤零零放在旁边（站长原则 P28）。 (from run_a38010e0-213-design)

## Open issues
- 2026-12-09 · QA keeps finding: tech-seo:route:cookies:description:expected "The cookies Slowed and Reverb sets for sign-in and checkout, why the audio work needs none, and how to clear them." with its paid plan shown as coming soon,  — why: it blocked 6 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 6×] (from run_8598628a-d00-infra-qa)
- 2026-12-08 · QA keeps finding [owner-request.orq-r1lizhey1m]: owner-request:/account/: Owner request [orq_r1lizhey1m] ("新建 /account/ 页面（登录后看到当前套餐、取消订阅、按 "Full refund within 7 days · Cancel anytime" 申请退款的入口；未登录时显示登录），并把 /account/ 加进站点 — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_35fe2246-199-infra-qa)
- 2026-12-08 · The owner keeps asking for a live /account/ page (orq_r1lizhey1m, orq_r15xavc78s). While the free-first launch is on (lib/site-config.json freeFirstLaunch.reason = accounts_missing) the build check's free_first_entry_poi — why: done-criteria.md:172 and owner-accounts.md:26-28 say this version offers no sign-in, accounts or checkout; three earlier rounds were lost to an /account/ link that 404'd, and check_site_setup shows googleSignIn.configured false while Stripe keys exist. (from run_35fe2246-199)
- 2026-12-08 · QA keeps finding: route-1:security:open-redirect:location write from a non-literal target (possible open redirect): location.pathname — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 10×] (from run_776c78a6-d14-infra-qa)
- 2026-12-08 · Home still carries a 973-word unbroken text run from "What slowed and reverb means" with no figure/table/tool anchor, and only one raster picture on the page (QA route-1:text-run, route-1:page-order, route-1:design-tell: — why: Left open deliberately: the fix is artwork that belongs inside those sections (P30 — a picture tied to its section, never stock filler), not more copy cutting; the copy facts were kept. Needs the design/next round, not a copy edit. (from run_ef515237-302)
- 2026-12-08 · QA keeps finding: semantic:route:refunds:cta:/account/:CTA target /account/ is not a configured route — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_67c5ba7a-995)
- 2026-12-07 · 次按钮（Play）的 2px 边线在结果卡底色 #12414d 上必须用 #6fbccb（5.2:1），不能用 --line #2f7c8c（只有 2.3:1）；滑轨的 disabled 态要整条不透明度 .42，不能只换 accent-color。 — why: 首屏渲染实测：controls:contrast 报次按钮边线 2.3:1、slider 未就绪态与静止态 ΔE 0.0，Q​A 会按同一把尺子量成品页。 (from run_a38010e0-213-design)

## Lessons
- 2026-12-08 · content/*.json writes every table row as {"cells": [...]}; components/native/PageSections.tsx Table() must read row.cells (a header-keyed lookup renders every cell empty and the table looks broken-but-present). — why: Four tables (home "four-versions"/"free-and-paid", pricing "comparison") shipped with blank cells for rounds because the renderer treated {cells:[...]} rows as records; 390px and 1440px screenshots showed empty boxes. (from run_ef515237-302)
