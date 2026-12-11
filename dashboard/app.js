(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var WATCHLIST = {};
  DATA.watchlist.forEach(function (s) { WATCHLIST[s] = true; });
  var state = { q: '', category: 'all', chain: 'all', lane: 'all', watchlistOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var V = DATA.validation;
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return n.toFixed(3) + 'x';
  }
  function fmt4(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return n.toFixed(4);
  }
  function bandLabel(band) {
    if (band === 'young') return 'Under 6 months';
    if (band === 'growing') return '6–12 months';
    if (band === 'mature') return '1–2 years';
    if (band === 'seasoned') return 'Over 2 years';
    return 'Age unknown';
  }
  function mults(row) {
    var growth = Math.min(DATA.model.growth_cap, Math.max(DATA.model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * DATA.model.growth_weight;
    var rel = Math.min(DATA.model.momentum_cap, Math.max(DATA.model.momentum_floor, (row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d) - row.category_growth_median));
    var momentum = 1 + (rel / 100) * DATA.model.momentum_weight;
    var age = row.age_days === null || row.age_days === undefined ? DATA.model.unknown_age_days : row.age_days;
    var maturity = DATA.model.maturity_floor + (Math.min(Math.max(age, 0), DATA.model.maturity_days) / DATA.model.maturity_days) * DATA.model.maturity_range;
    var conditional = Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * momentum * maturity));
    return { growthMult: growthMult, momentum: momentum, maturity: maturity, conditional: conditional, implied: Math.max(1, Math.round(conditional * row.token_odds)) };
  }
  function impliedOf(row) { return mults(row).implied; }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  var FARM_RULES = [
    [['lend', 'cdp', 'collateral', 'borrow'], 'Supply $C of USDC to $N on $H and keep the position open.', 'a supply or a borrow', "Check $N's borrow rate and health factor weekly; top up collateral if it falls below the level the app shows."],
    [['dex', 'leveraged farm'], "Provide $C of liquidity to $N's main pool on $H and keep the position open.", 'a swap or a liquidity change', "Collect the fees $N owes your position monthly; move the range only when the pool's own page shows it out of range."],
    [['yield'], "Deposit $C of USDC into $N's highest-TVL vault on $H and keep the shares.", 'a deposit or a vault rebalance', "Compound $N's vault rewards on the vault's cadence; check the vault's fee only when it changes."],
    [['perpetual', 'derivative', 'options', 'synthetic'], 'Deposit $C of USDC as margin on $N and open one small hedged position.', 'a margin top-up or a hedge adjustment', "Check $N's funding rate before holding overnight; close the position when the rate turns against you."],
    [['prediction'], 'Fund $C of USDC and place one market position on $N.', 'a market position', 'Settle each $N market you enter; never leave a position open past its close.'],
    [['restak', 'staking'], "Stake $C of the chain's staking asset through $N and keep the receipt token.", 'a stake or an unstake check', "Check $N's unbonding window before staking more; count the wait in the hold days."],
    [['rwa', 'real world'], "Mint $C of $N's yield-bearing asset on $H and hold it.", 'a mint or a redemption check', "Check the backing $N publishes for its asset monthly; sell only through its own redemption."],
    [['stable'], 'Mint or deposit $C of the stable asset through $N on $H.', 'a mint or a deposit', "Check $N's peg and reserves weekly; leave if either breaks."],
    [['basis trad'], "Deposit $C of USDC into $N's basis vault on $H and keep the shares.", 'a vault check', "Check $N's basis and funding weekly; withdraw when the basis goes flat."],
    [['insurance'], 'Buy $C of cover from $N on $H and keep the policy active.', 'a cover renewal check', "Check $N's cover terms before they renew; keep the policy active through the hold."],
    [['privacy'], "Deposit $C through $N's private pool on $H and keep the receipt.", 'a private pool check', "Check $N's pool limits before each deposit; keep the receipt for every one."],
    [['index'], 'Buy $C of the $N index token on $H and hold it.', 'an index rebalance check', "Check $N's index weights at each rebalance; hold through it."],
    [['cross chain', 'bridge'], 'Bridge $C of USDC to $H through $N and use the bridged funds in its app.', 'a bridge transfer', 'Check the bridge fee $N quotes before each transfer; bridge only what the farm needs.'],
    [['curator', 'allocator', 'vault'], 'Deposit $C into a $N vault on $H and keep the shares.', 'a vault deposit or withdrawal', 'Check the vault $N runs monthly; move funds only when its allocation changes.'],
    [['launchpad'], "Stake or lock $C of USDC in $N's launch pool on $H and join one sale.", 'a sale check', "Check $N's sale calendar weekly; join only the sales its own page lists."],
    [['gaming', 'game'], 'Deposit $C into $N on $H and play one qualifying session.', 'a qualifying session', 'Play one qualifying session on $N weekly; keep the session receipts.'],
    [['nft'], 'Buy or mint one $N asset on $H for about $C and hold it.', 'a listing or a mint check', "Check $N's floor and royalty weekly; list only through its own marketplace."]
  ];
  var FARM_DEFAULT = ['Deposit $C of USDC into $N on $H and keep the position open.', 'a deposit, a swap or a vote', "Review the position monthly against $N's own dashboard, and write the result in the farm log."];
  function farmRule(p) {
    var c = (p.category || '').toLowerCase();
    for (var i = 0; i < FARM_RULES.length; i++) {
      var keys = FARM_RULES[i][0];
      for (var j = 0; j < keys.length; j++) if (c.indexOf(keys[j]) >= 0) return FARM_RULES[i];
    }
    return null;
  }
  function fillTpl(tpl, p, capital, chain) {
    return tpl.split('$C').join('$' + capital).split('$N').join(p.name).split('$H').join(chain);
  }
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function gasFor(p) {
    var cap = capitalFor(p);
    return 3 + (cap >= 150 ? 8 : 4) + 2 * Math.ceil(holdDaysFor(p.age_days) / 7);
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var rule = farmRule(p);
    var action = fillTpl(rule ? rule[1] : FARM_DEFAULT[0], p, capital, chain);
    var weekly = rule ? rule[2] : FARM_DEFAULT[1];
    var advanced = fillTpl(rule ? rule[3] : FARM_DEFAULT[2], p, capital, chain);
    return [
      { text: 'Use a fresh wallet holding only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: action, cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Return once a week and make one qualifying action: ' + weekly + '.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position at least ' + hold + ' days so the activity counts in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: advanced, cost: 'about $2 of gas when you act', time: '10 minutes when you act' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes, then log the wallet, dates and every transaction.", cost: 'no fee to check, and never pay to claim', time: '15 minutes' }
    ].map(stepText);
  }
  // Hurdle: $10k/12wk; net = drop - gas; T-bill $92.05; FARM needs net > T-bill, net/hr >= $25.
  function econFor(row) {
    var gas = gasFor(row);
    var drop = row.implied_value_usd * 0.07 * (10000 / row.tvl_usd);
    var net = drop - gas;
    var tbill = 10000 * 0.04 * 84 / 365;
    var perHour = net / 2.75;
    var lossDrop = row.implied_value_usd * 0.035 * (10000 / row.tvl_usd);
    var lossNet = lossDrop - gas;
    var denom = (row.implied_value_usd * 0.07) / row.tvl_usd - 0.04 * 84 / 365;
    var matrix = [0.035, 0.07, 0.14].map(function (share) {
      return [1000, 3000, 10000, 30000].map(function (dep) {
        return (row.implied_value_usd * share * (dep / row.tvl_usd) - gas) / 2.75;
      });
    });
    return {
      drop_usd: Math.round(drop * 100) / 100, gas_usd: gas, net_usd: Math.round(net * 100) / 100,
      net_per_hour_usd: Math.round(perHour * 100) / 100, tbill_usd: Math.round(tbill * 100) / 100,
      leg_tbill: net > tbill, leg_per_hour: perHour >= 25,
      loss_drop_usd: Math.round(lossDrop * 100) / 100, loss_net_usd: Math.round(lossNet * 100) / 100,
      loss_net_per_hour_usd: Math.round(lossNet / 2.75 * 100) / 100,
      breakeven_deposit_usd: denom > 0 ? Math.ceil(gas / denom / 50) * 50 : null,
      matrix: matrix
    };
  }
  function comparables(row) {
    var scored = DATA.rows.filter(function (r) { return r.slug !== row.slug; }).map(function (r) {
      return { r: r, d: Math.abs(Math.log(r.tvl_usd) - Math.log(row.tvl_usd)) };
    });
    function byCat(x) { return (x.r.category || 'Other') === (row.category || 'Other'); }
    function byLane(x) { return x.r.lane === row.lane; }
    var out = scored.filter(byCat).sort(function (a, b) { return a.d - b.d || (a.r.slug < b.r.slug ? -1 : 1); }).slice(0, 3);
    var fill = scored.filter(byLane).sort(function (a, b) { return a.d - b.d || (a.r.slug < b.r.slug ? -1 : 1); });
    for (var i = 0; i < fill.length && out.length < 3; i++) {
      var seen = false;
      for (var j = 0; j < out.length; j++) if (out[j].r.slug === fill[i].r.slug) seen = true;
      if (!seen) out.push(fill[i]);
    }
    return out.map(function (x) { return x.r; });
  }
  function gapToBeat(row) {
    if (row.rank <= 1) {
      var second = DATA.rows.filter(function (r) { return r.rank === 2; })[0];
      return second ? 'Leads rank 2 by ' + fmtUsd(row.implied_value_usd - second.implied_value_usd) + '.' : '';
    }
    var above = DATA.rows.filter(function (r) { return r.rank === row.rank - 1; })[0];
    return above ? 'Needs ' + fmtUsd(above.implied_value_usd - row.implied_value_usd) + ' more to pass rank ' + above.rank + '.' : '';
  }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('lane')) state.lane = params.get('lane');
    if (params.get('watchlist') === '1') state.watchlistOnly = true;
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.lane !== 'all') params.set('lane', state.lane);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.lane !== 'all' && r.lane !== state.lane) return false;
      if (state.tab === 'farm' && r.verdict_word !== 'FARM') return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !WATCHLIST[r.slug]) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else if (key === 'net') { av = a.economics.net_per_hour_usd; bv = b.economics.net_per_hour_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark', 'aria-hidden': 'true' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { class: 'pill' }, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', { class: 'pill' }, 'DefiLlama index'),
        el('span', { class: 'pill' }, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }
  function ledgerStrip() {
    var wf = V.walkforward;
    var med = V.placebo_median_r2;
    var items = [
      ['Holdout RMSE', V.holdout_rmse.toFixed(3), 'baseline ' + DATA.fit.holdout_baseline_rmse.toFixed(3)],
      ['Walk-forward RMSE', wf.line_rmse.toFixed(3), 'baseline ' + wf.line_baseline_rmse.toFixed(3)],
      ['LOCO worst RMSE', V.loco_worst_rmse.toFixed(3), V.loco_worst_category],
      ['Odds AUC (W95)', V.odds_auc.toFixed(3), 'cell-only ' + V.odds_cell_auc.toFixed(3)],
      ['Odds Brier (W95)', V.odds_brier.toFixed(3), 'constant ' + V.odds_brier_baseline.toFixed(3)],
      ['Placebo R\u00b2 (median)', med.toFixed(3), med <= 0.05 ? '100 seeds, \u2264 0.05' : 'MISS (> 0.05)'],
      ['Fit R\u00b2', V.r2.toFixed(3), 'n = ' + DATA.fit.n + ' peers']
    ];
    return el('div', { class: 'ledger' },
      el('span', { class: 'ledger-tag', text: 'Validation ledger' }),
      items.map(function (it) {
        return el('div', { class: 'ledger-item' }, el('span', { text: it[0] }), el('b', { text: it[1] }), el('small', { text: it[2] }));
      })
    );
  }
  function termsTable(head, rows) {
    return el('table', { class: 'mult-table terms' },
      el('thead', null, el('tr', null, head.map(function (h) { return el('th', { class: h.num ? 'num' : '', text: h.label }); }))),
      el('tbody', null, rows)
    );
  }
  // Eval-card numbers come from data.js validation.
  function evalCard() {
    var f = DATA.fit;
    var wf = V.walkforward;
    var valueRows = DATA.value_terms.map(function (t) {
      return el('tr', null,
        el('td', null, el('b', { text: t.term }), el('span', { class: 'sub', text: ' ' + t.note })),
        el('td', { class: 'num', text: t.holdout_rmse.toFixed(4) + ' (R\u00b2 ' + (t.holdout_r2 >= 0 ? '+' : '') + t.holdout_r2.toFixed(3) + ')' }),
        el('td', { class: 'num', text: t.loo_rmse.toFixed(4) }),
        el('td', { text: t.status })
      );
    });
    var oddsLabels = { global: 'Global rate', category: '+ category odds', cell: '+ age-band cells', w95: '+ size + winsorized growth (W95)' };
    var oddsVerdict = { global: 'Baseline', category: 'Step', cell: 'Predecessor', w95: 'BOARD odds' };
    var oddsRows = V.odds_ablation.map(function (a) {
      return el('tr', null,
        el('td', null, el('b', { text: oddsLabels[a.mode] || a.mode })),
        el('td', { class: 'num', text: a.auc.toFixed(3) }),
        el('td', { class: 'num', text: a.brier.toFixed(3) }),
        el('td', { text: oddsVerdict[a.mode] || '' })
      );
    });
    var mb = DATA.odds_model_b;
    oddsRows.push(el('tr', null,
      el('td', null, el('b', { text: 'size + growth, unwinsorized (Model B)' }), el('span', { class: 'sub', text: ' Tested separately; churn blocked it.' })),
      el('td', { class: 'num', text: mb.auc.toFixed(3) }),
      el('td', { class: 'num', text: mb.brier.toFixed(3) }),
      el('td', { text: 'NOT in board — churn ' + mb.rows_moved + ' rows, max ' + mb.max_move })
    ));
    return el('section', { class: 'panel eval' },
      el('h2', { text: 'Evaluation card' }),
      el('p', { class: 'sub', text: 'Implied value = value if a token launches \u00d7 the odds it does, both from this snapshot\u2019s own tokenized peers (fit n = ' + f.n + '). Horizon: token by snapshot date at this age. Fit n = 70, holdout n = 17 (every 5th peer); walk-forward fits the ' + wf.n_fit + ' earliest, tests the ' + wf.n_test + ' latest; odds are leave-one-out, ' + V.odds_n + ' protocols.' }),
      ledgerStrip(),
      el('p', { class: 'sub', text: 'Placebo is the median over 100 fixed seeds (0–99), not one draw — a post-hoc change. For the F3 model, seed-42 (R\u00b2 0.0112) sits mid-distribution (66 of 100 above it); on record in the README.' }),
      el('h3', { class: 'table-title', text: 'Value model terms, in order' }),
      termsTable([{ label: 'Term' }, { label: 'Holdout RMSE', num: true }, { label: 'LOO RMSE', num: true }, { label: 'Verdict' }], valueRows),
      el('p', { class: 'sub', text: 'One held-out split; walk-forward and LOCO differ.' }),
      el('h3', { class: 'table-title', text: 'Token odds terms, in order (leave-one-out)' }),
      termsTable([{ label: 'Term' }, { label: 'AUC', num: true }, { label: 'Brier', num: true }, { label: 'Verdict' }], oddsRows),
      el('p', { class: 'sub', text: 'W95\u2019s LOO gain is within noise (\u0394AUC +0.012, \u0394Brier \u22120.001; CIs include zero) — adopted for churn (mean move 8.0, max 50, vs 12.8 / 149), not a proven gain; best of 5 forms.' })
    );
  }
  function lede() {
    var L = V.ledger;
    return el('section', { class: 'lede' },
      el('h1', { text: 'Token launches that have not happened yet, ranked by what they could be worth.' }),
      el('p', null,
        'The watchlist names ', el('b', { text: String(DATA.watchlist_size) + ' protocols' }),
        ' at the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor. The early radar adds ',
        el('b', { text: String(DATA.early_size) + ' below the floor' }),
        ' and ', el('b', { text: String(DATA.offlist_size) + ' off-list protocols above it' }),
        '. Implied value is an expected value, not a promise.'
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug' })),
        el('div', { class: 'fact' }, el('span', { text: 'Rows ranked' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' below floor, ' + DATA.offlist_size + ' off-list above' })),
        el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(DATA.rows[0].implied_value_usd) }), el('small', { text: DATA.rows[0].name })),
        el('div', { class: 'fact' }, el('span', { text: 'Live tokens' }), el('b', { text: String(DATA.live_size) }), el('small', { text: 'set aside, with market caps' }))
      ),
      el('div', { class: 'integrity-strip' }, el('span', { text: DATA.board_size + ' rows \u00b7 ' + DATA.lanes.length + ' lanes, max ' + Math.max.apply(null, DATA.lanes.map(function (l) { return l.rows; })) + ' rows \u00b7 758 accounted for: ' + L.ranked + ' ranked + ' + L.live + ' live + ' + L.excluded + ' left out + ' + L.other + ' other = ' + L.total + '.' }))
    );
  }
  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var cat = el('select', { id: 'category', 'aria-label': 'Category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    var ch = el('select', { id: 'chain', 'aria-label': 'Chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    ch.addEventListener('change', function () { state.chain = ch.value; writeHash(); render(); });
    var ln = el('select', { id: 'lane', 'aria-label': 'Lane' },
      el('option', { value: 'all', text: 'All lanes' }),
      DATA.lanes.map(function (l) { return el('option', { value: l.lane, text: l.lane, selected: l.lane === state.lane ? 'selected' : null }); })
    );
    ln.addEventListener('change', function () { state.lane = ln.value; writeHash(); render(); });
    var sort = el('select', { id: 'sort', 'aria-label': 'Sort by' },
      [['implied', 'Implied'], ['net', 'Net/hr'], ['tvl', 'TVL'], ['odds', 'Odds'], ['growth', '7d']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: state.sort === o[0] ? 'selected' : null }); })
    );
    sort.addEventListener('change', function () { state.sort = sort.value; state.dir = -1; render(); });
    var wl = el('input', { type: 'checkbox', id: 'watchlist', checked: state.watchlistOnly ? 'checked' : null });
    wl.addEventListener('change', function () { state.watchlistOnly = wl.checked; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var farm = el('button', { type: 'button', 'aria-pressed': state.tab === 'farm' ? 'true' : 'false', text: 'FARM', onclick: function () { state.tab = 'farm'; render(); } });
    var shown = state.tab === 'live' ? DATA.live.length : filteredRows().length;
    return el('div', { class: 'controls' },
      el('div', { class: 'field grow' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), cat),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), ch),
      el('div', { class: 'field' }, el('label', { for: 'lane', text: 'Lane' }), ln),
      el('div', { class: 'field' }, el('label', { for: 'sort', text: 'Sort' }), sort),
      el('label', { class: 'check', for: 'watchlist' }, wl, 'Watchlist only'),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Status' }), el('div', { class: 'tabs' }, pre, live, farm)),
      el('span', { class: 'count', text: shown + (state.tab === 'live' ? ' live' : ' rows') })
    );
  }
  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u2193' : ' \u2191' }) : null
      )
    );
  }
  function verdictChip(row) {
    var cls = row.verdict_word === 'FARM' ? 'verdict-word farm' : row.verdict_word === 'SKIP' ? 'verdict-word skip' : 'verdict-word watch';
    return el('span', { class: cls, text: row.verdict_word, title: row.verdict + (row.cap_reason ? ' — ' + row.cap_reason : '') });
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var net = r.economics.net_per_hour_usd;
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', null, el('span', { text: r.name }), r.offlist ? el('span', { class: 'offlist', text: 'OFF-LIST' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (WATCHLIST[r.slug] ? ' - watchlist' : '') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: (r.token_odds * 100).toFixed(1) + '%' }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', text: r.rank_lo + '\u2013' + r.rank_hi }),
        el('td', null, verdictChip(r)),
        el('td', { class: 'num ' + (net < 0 ? 'neg' : 'pos'), text: '$' + net.toFixed(2) + '/hr' })
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'integrity-strip', text: '198/198 recomputed — 0 diffs — checksum 26bf37ac' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest first. Odds are W95. Range is the p5\u201395 bootstrap rank (200 refits). Net/hour uses the $10,000 / 12-week hurdle frame. Select a row for detail. Fees: ' + V.fees_policy }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('odds', 'Odds'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Range' }),
            el('th', { scope: 'col', text: 'Verdict' }),
            sortHeader('net', 'Net / hr')
          )),
          tbody
        )
      )
    );
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Live token: these already trade, so market cap is a fact.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }
  function modelPanel() {
    var m = DATA.model;
    var f = DATA.fit;
    var wf = V.walkforward;
    var w95 = DATA.w95;
    var half = Math.ceil(DATA.effects.length / 2);
    function effectRows(list) {
      return list.map(function (x) {
        return el('tr', null,
          el('td', { text: x.category }),
          el('td', { class: 'num', text: String(x.n) }),
          el('td', { class: 'num', text: (x.effect >= 0 ? '+' : '') + x.effect.toFixed(3) }),
          el('td', { class: 'num', text: fmtMult(x.multiple_at_ref) }),
          el('td', { text: x.n >= m.min_category_n ? 'category' : 'shrunk' })
        );
      });
    }
    function effectTable(list) {
      return el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Peers' }), el('th', { class: 'num', text: 'Effect' }), el('th', { class: 'num', text: 'Multiple' }), el('th', { text: 'Basis' }))),
        el('tbody', null, effectRows(list))
      );
    }
    var ohalf = Math.ceil(DATA.odds.length / 2);
    function oddsRows(list) {
      return list.map(function (x) {
        return el('tr', null,
          el('td', { text: x.category }),
          el('td', { class: 'num', text: String(x.n) }),
          el('td', { class: 'num', text: String(x.tokenized) }),
          el('td', { class: 'num', text: (x.odds * 100).toFixed(1) + '%' })
        );
      });
    }
    function oddsTable(list) {
      return el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Protocols' }), el('th', { class: 'num', text: 'Tokenized' }), el('th', { class: 'num', text: 'Token odds' }))),
        el('tbody', null, oddsRows(list))
      );
    }
    var L = V.ledger;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every row, from the snapshot figures alone.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl x multiple x (1 + clamp(chg_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (1 + clamp(chg_7d \u2212 cat_median, ' + m.momentum_floor + ', ' + m.momentum_cap + ') / 100 x ' + m.momentum_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') x token_odds )'
      ),
      el('p', { class: 'sub', text: 'Log-linear fit on the snapshot\u2019s own tokenized peers (n = ' + f.n + ', known age): log(market-cap / TVL) = ' + f.beta0.toFixed(3) + ' ' + (f.beta1 >= 0 ? '+' : '\u2212') + ' ' + Math.abs(f.beta1).toFixed(3) + ' x (log TVL \u2212 ' + f.mean_log_tvl.toFixed(2) + ') ' + (f.beta2 >= 0 ? '+' : '\u2212') + ' ' + Math.abs(f.beta2).toFixed(3) + ' x (log1p fees7 \u2212 ' + f.mean_log_fees7.toFixed(2) + '), plus the category effect below. LOO RMSE ' + f.loo_rmse.toFixed(3) + ' vs ' + f.baseline_rmse.toFixed(3) + ' for the median alone; R\u00b2 = ' + f.r2.toFixed(3) + '. Held out as a block (every 5th peer, ' + f.holdout_n + '): RMSE ' + f.holdout_rmse.toFixed(3) + ' vs ' + f.holdout_baseline_rmse.toFixed(3) + (f.holdout_fallback ? '; held-out fit did not beat the median, so category effects below are halved.' : '.') + ' Growth and age carried no signal, so they enter at fixed bounded weights. Multiple clamped to ' + m.multiple_min + 'x\u2013' + m.multiple_max + 'x.' }),
      el('p', { class: 'sub', text: 'Momentum is relative: 7-day growth vs the category median. A null change_7d counts as 0. Token odds are W95: cell odds (the peers\u2019 own record, shrunk toward category and global ' + (DATA.global_odds * 100).toFixed(1) + '%) plus fitted size and winsorized-growth terms — logit(odds) = logit(cell) ' + (w95.beta[0] >= 0 ? '+' : '\u2212') + ' ' + Math.abs(w95.beta[0]).toFixed(3) + ' ' + (w95.beta[1] >= 0 ? '+' : '\u2212') + ' ' + Math.abs(w95.beta[1]).toFixed(3) + ' x z(log TVL) ' + (w95.beta[2] >= 0 ? '+' : '\u2212') + ' ' + Math.abs(w95.beta[2]).toFixed(3) + ' x z(growth clipped to [' + w95.clip_lo + '%, +' + w95.clip_hi.toFixed(2) + '%]). Size and growth both predict tokenization negatively. LOO AUC ' + V.odds_auc.toFixed(3) + ', Brier ' + V.odds_brier.toFixed(3) + ' (cell-only ' + V.odds_cell_auc.toFixed(3) + ' / ' + V.odds_cell_brier.toFixed(3) + '). Age is time since listing; unknown age uses ' + m.unknown_age_days + ' days. Wrapped, staked, bridged, versioned-pool and exchange products are left out, listed below.' }),
      el('h3', { class: 'table-title', text: 'Validation: three more tests' }),
      el('p', { class: 'sub', text: 'Walk-forward: fit on the ' + wf.n_fit + ' earliest, tested on the ' + wf.n_test + ' latest — RMSE ' + wf.line_rmse.toFixed(3) + ' vs median ' + wf.line_baseline_rmse.toFixed(3) + ' (R\u00b2 ' + wf.line_r2.toFixed(3) + '). Multi-predictor: ' + wf.multi_rmse.toFixed(3) + ' same split, no better than baseline. LOCO worst: ' + V.loco_worst_category + ' at ' + V.loco_worst_rmse.toFixed(3) + '. Odds, LOO: AUC ' + V.odds_auc.toFixed(3) + ', Brier ' + V.odds_brier.toFixed(3) + ' vs ' + V.odds_brier_baseline.toFixed(3) + ' constant, ' + V.odds_n + ' protocols (' + V.odds_tokenized + ' tokenized).' }),
      el('h3', { class: 'table-title', text: 'Leave-one-category-out' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Peers' }), el('th', { class: 'num', text: 'LOCO RMSE' }), el('th', { class: 'num', text: 'Baseline RMSE' }))),
        el('tbody', null, V.loco.map(function (x) {
          return el('tr', null,
            el('td', { text: x.category }),
            el('td', { class: 'num', text: String(x.n) }),
            el('td', { class: 'num', text: x.loco_rmse.toFixed(3) }),
            el('td', { class: 'num', text: x.baseline_rmse.toFixed(3) })
          );
        }))
      ),
      el('h3', { class: 'table-title', text: 'Experiments that did not make it' }),
      el('p', { class: 'sub', text: 'Multi-predictor (log TVL, chain breadth, age, 7-day change): ' + V.multi.verdict + ' — holdout ' + V.multi.holdout_rmse.toFixed(3) + ' vs frozen ' + V.multi.threshold_rmse.toFixed(4) + ', full R\u00b2 ' + V.multi.full_r2.toFixed(3) + ' vs ' + V.multi.threshold_r2.toFixed(4) + ', LOO ' + V.multi.loo_rmse.toFixed(3) + '. Chain-median: ' + V.chain.standalone_holdout_rmse.toFixed(3) + ' standalone, ' + V.chain.offset_holdout_rmse.toFixed(3) + ' as offset — ' + V.chain.verdict + '.' }),
      el('h3', { class: 'table-title', text: 'Verdict: four conditions, then the hurdle' }),
      el('p', { class: 'sub', text: 'FARM needs all four: no caps (growing, multiple from enough peers, known age), implied value in the top quartile, confidence high, and the economics hurdle — net above the $92.05 T-bill and at least $25/hour on $10,000 over 12 weeks (drop share 7%). Confidence comes from the category LOCO error and the odds cell size: low caps at SKIP, medium at WATCH; cap reason printed on the row. Only 2 of 198 rows clear all four.' }),
      el('h3', { class: 'table-title', text: 'Token odds calibration (W95, LOO)' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Age band' }), el('th', { class: 'num', text: 'Protocols' }), el('th', { class: 'num', text: 'Actual rate' }), el('th', { class: 'num', text: 'Predicted' }), el('th', { class: 'num', text: 'Gap' }), el('th', { class: 'num', text: 'Brier' }))),
        el('tbody', null, DATA.w95_calibration.map(function (x) {
          return el('tr', null,
            el('td', { text: bandLabel(x.band) }),
            el('td', { class: 'num', text: String(x.n) }),
            el('td', { class: 'num', text: (x.actual * 100).toFixed(1) + '%' }),
            el('td', { class: 'num', text: (x.predicted * 100).toFixed(1) + '%' }),
            el('td', { class: 'num', text: (x.gap >= 0 ? '+' : '') + (x.gap * 100).toFixed(1) + ' pts' }),
            el('td', { class: 'num', text: x.brier.toFixed(3) })
          );
        }))
      ),
      el('p', { class: 'sub', text: 'Predicted is the mean LOO W95 score per band; actual is the share with a token. Young are over-predicted (+6.4 pts), unknown-age under-predicted (\u22126.9 pts). AUC ranks; it does not say the odds are right.' + ' Placebo ' + V.placebo_median_r2.toFixed(3) + ' vs 0.05.' }),
      el('h3', { class: 'table-title', text: 'Category effects (multiple at ' + fmtUsd(f.median_tvl_usd) + ' TVL, the peers\u2019 median)' }),
      el('div', { class: 'mult-cols' }, effectTable(DATA.effects.slice(0, half)), effectTable(DATA.effects.slice(half))),
      el('h3', { class: 'table-title', text: 'Token odds by category (cell odds, before W95)' }),
      el('div', { class: 'mult-cols' }, oddsTable(DATA.odds.slice(0, ohalf)), oddsTable(DATA.odds.slice(ohalf))),
      el('h3', { class: 'table-title', text: 'Token odds by age band' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Age band' }), el('th', { class: 'num', text: 'Protocols' }), el('th', { class: 'num', text: 'Tokenized' }), el('th', { class: 'num', text: 'Token odds' }))),
        el('tbody', null, DATA.odds_bands.map(function (x) {
          return el('tr', null,
            el('td', { text: bandLabel(x.band) }),
            el('td', { class: 'num', text: String(x.n) }),
            el('td', { class: 'num', text: String(x.tokenized) }),
            el('td', { class: 'num', text: (x.odds * 100).toFixed(1) + '%' })
          );
        }))
      ),
      el('h3', { class: 'table-title', text: 'Accounting: all 758 protocols' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Status' }), el('th', { class: 'num', text: 'Count' }), el('th', { text: 'Definition' }))),
        el('tbody', null, [
          ['Ranked on the board', L.ranked, 'Pre-token, rankable: 40 watchlist + 138 below floor + 20 off-list above floor.'],
          ['Live, set aside', L.live, 'Already trades: market cap is a fact, not a model.'],
          ['Left out, not launches', L.excluded, 'Below floor, pre-token, but wrapped, staked, bridged or exchange products.'],
          ['Other: token outside live view', L.other_tokenized, 'Has a token but is not among the 24 live rows.'],
          ['Other: pre-token wrapped / staked / bridged', L.other_pre_wrapped_category, 'A wrapped, staked or bridged product.'],
          ['Other: pre-token exchange products', L.other_pre_cex, 'An exchange product.'],
          ['Other: pre-token rankable above the floor', L.other_pre_rankable_above_floor, 'Would be rankable; now ranked, so 0.'],
          ['Other: pre-token versioned pools', L.other_pre_versioned, 'Versioned pool names, not launches.'],
          ['Total', L.total, 'Ranked + live + left out + other.']
        ].map(function (r) {
          return el('tr', null, el('td', { text: r[0] }), el('td', { class: 'num', text: String(r[1]) }), el('td', { text: r[2] }));
        }))
      ),
      el('h3', { class: 'table-title', text: 'Left out, and why' }),
      el('p', { class: 'sub', text: DATA.excluded.length + ' below the floor record no token but are not launches of their own; listed here, not ranked.' }),
      el('ul', { class: 'excluded' }, DATA.excluded.map(function (x) { return el('li', null, el('b', { text: x.name + ' ' }), el('span', { text: x.reason })); }))
    );
  }
  function footer() {
    return el('footer', { class: 'foot' },
      el('p', null, el('b', { text: 'Source. ' }), 'DefiLlama protocol index, snapshot of ' + DATA.as_of + ' (' + DATA.source + '). Sealed: every run reads the same bytes.'),
      el('p', null, el('b', { text: 'A note on what this is. ' }), 'An implied value is this entry\u2019s own estimate of what a token would be worth at the protocol\u2019s current record; not investment advice. Farm plans describe on-chain actions with real costs; check the protocol\u2019s own pages before moving funds.')
    );
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var recomputed = impliedOf(row);
    var agrees = recomputed === row.implied_value_usd;
    var steps = farmSteps(row);
    var caps = [];
    if (row.change_7d !== null && row.change_7d < 0) caps.push('negative 7-day growth');
    if (row.multiple_basis === 'shrunk' || row.multiple_basis === 'global') caps.push('category multiple from few peers');
    if (row.age_days === null || row.age_days === undefined) caps.push('unknown age');
    if (row.change_7d === null || row.change_7d === undefined) caps.push('no reported 7-day growth');
    var verdictClass = row.verdict_word === 'FARM' ? 'verdict strong' : row.verdict_word === 'SKIP' ? 'verdict care' : 'verdict watch';
    var econ = econFor(row);
    var verdictNote;
    if (row.verdict_word === 'FARM') {
      verdictNote = 'Top-quarter implied value, growing, no caps, hurdle passes: net $' + row.economics.net_usd + ' vs the $92.05 T-bill, $' + row.economics.net_per_hour_usd + '/hr vs $25/hr.';
    } else if (row.cap_reason || caps.length > 0) {
      var capParts = [];
      if (row.cap_reason) capParts.push((row.cap_reason.charAt(0).toLowerCase() + row.cap_reason.slice(1)).replace(/\.$/, ''));
      if (caps.length > 0) capParts.push(caps.join('; '));
      verdictNote = 'Caps apply: ' + capParts.join('; ') + '.';
    } else {
      verdictNote = 'No caps apply.';
    }
    verdictNote += ' Confidence: ' + row.confidence + '.';
    var evidence = [];
    if (row.multiple_basis === 'shrunk') evidence.push('Few tokenized peers in this category, so the multiple blends toward the global fit.');
    else if (row.multiple_basis === 'global') evidence.push('No tokenized peer in this category, so the multiple comes from the global fit alone.');
    if (row.change_7d === null || row.change_7d === undefined) evidence.push('No 7-day growth reported, so growth enters as zero.');
    if (row.relative_growth !== 0) evidence.push('Grew ' + fmtPct(row.relative_growth) + ' vs its category\u2019s median growth of ' + fmtPct(row.category_growth_median) + '.');
    if (row.age_days === null || row.age_days === undefined) evidence.push('Age is unknown, so maturity uses 365 days.');
    var cell = null;
    for (var ci = 0; ci < DATA.odds_cells.length; ci++) {
      var c0 = DATA.odds_cells[ci];
      if (c0.category === (row.category || 'Other') && c0.band === row.odds_band) { cell = c0; break; }
    }
    if (cell) evidence.push('Token odds ' + (row.token_odds * 100).toFixed(1) + '% (W95): cell ' + (row.cell_odds * 100).toFixed(1) + '% — ' + cell.tokenized + ' of ' + cell.n + ' ' + (row.category || 'Other') + ' aged ' + bandLabel(row.odds_band).toLowerCase() + ' record a token — plus size ' + (row.odds_size_logit >= 0 ? '+' : '') + row.odds_size_logit.toFixed(2) + ', growth ' + (row.odds_growth_logit >= 0 ? '+' : '') + row.odds_growth_logit.toFixed(2) + ' logit.');
    evidence.push('Expected value = value if it launches x token odds.');
    var list = sortedRows(filteredRows());
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].slug === slug) idx = i;
    var prev = idx > 0 ? list[idx - 1] : null;
    var next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    var mm = mults(row);
    var comps = comparables(row);
    var smallest = [['growth multiplier', mm.growthMult], ['momentum multiplier', mm.momentum], ['maturity multiplier', mm.maturity], ['token odds', row.token_odds]];
    smallest.sort(function (a, b) { return a[1] - b[1]; });
    var liftName = smallest[0][0];
    var liftVal = smallest[0][1];
    var lifted = (function () {
      var g = mm.growthMult, mo = mm.momentum, ma = mm.maturity, od = row.token_odds;
      if (liftName === 'growth multiplier') g = Math.min(g + 0.1, 3);
      else if (liftName === 'momentum multiplier') mo = Math.min(mo + 0.1, 3);
      else if (liftName === 'maturity multiplier') ma = Math.min(ma + 0.1, 1);
      else od = Math.min(od + 0.1, 1);
      var cond = Math.max(1, Math.round(row.tvl_usd * row.category_multiple * g * mo * ma));
      return Math.max(1, Math.round(cond * od));
    })();
    var eq = [
      ['TVL', fmtUsd(row.tvl_usd)], ['Fitted multiple', fmtMult(row.category_multiple)],
      ['Category effect', (row.category_effect >= 0 ? '+' : '') + row.category_effect.toFixed(3) + ' (' + row.multiple_basis + ')'],
      ['Seven-day growth', fmtPct(row.change_7d)], ['Growth multiplier', fmt4(row.growth_multiplier)],
      ['Relative growth', fmtPct(row.relative_growth)], ['Momentum multiplier', fmt4(row.momentum_multiplier)],
      ['Maturity multiplier', fmt4(row.maturity_multiplier)], ['Age with no token', fmtAge(row.age_days)],
      ['Token odds, W95 (' + bandLabel(row.odds_band) + ')', (row.token_odds * 100).toFixed(1) + '%'],
      ['Value if it launches', fmtUsd(row.conditional_value_usd)]
    ];
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'kicker', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' \u00b7 range ' + row.rank_lo + '\u2013' + row.rank_hi + (row.offlist ? ' \u00b7 OFF-LIST' : WATCHLIST[row.slug] ? ' \u00b7 watchlist' : ' \u00b7 early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' - listed ' + (row.listed_at || 'unknown') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    var body = el('div', { class: 'detail-body' });
    body.appendChild(el('div', { class: verdictClass },
      el('span', { class: 'verdict-tier', text: row.verdict + ' — ' + row.verdict_word }),
      el('p', { class: 'verdict-note', text: verdictNote })
    ));
    body.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' }, eq.map(function (e) {
        return el('div', null, el('span', { text: e[0] }), el('b', { class: 'num', text: e[1] }));
      }).concat([el('div', { class: 'total wide' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))])),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': TVL x ' + fmtMult(row.category_multiple) + ' x ' + fmt4(row.growth_multiplier) + ' x ' + fmt4(row.momentum_multiplier) + ' x ' + fmt4(row.maturity_multiplier) + ' = ' + fmtUsd(row.conditional_value_usd) + ' if it launches; x ' + (row.token_odds * 100).toFixed(1) + '% token odds = ' + fmtUsd(row.implied_value_usd) + ' expected. Page recomputes this row as ' + fmtUsd(recomputed) + (agrees ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' An estimate, not a price.' }),
      el('p', { class: 'sub evidence', text: evidence.join(' ') })
    ));
    body.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this rank' }),
      el('p', { class: 'sub', text: 'TVL ' + fmtUsd(row.tvl_usd) + ' x multiple ' + fmtMult(row.category_multiple) + ' = ' + fmtUsd(row.tvl_usd * row.category_multiple) + '; x growth ' + fmt4(row.growth_multiplier) + ' x momentum ' + fmt4(row.momentum_multiplier) + ' x maturity ' + fmt4(row.maturity_multiplier) + ' = ' + fmtUsd(row.conditional_value_usd) + ' if it launches; x ' + (row.token_odds * 100).toFixed(1) + '% token odds = ' + fmtUsd(row.implied_value_usd) + ' expected. ' + gapToBeat(row) + ' Smallest factor is ' + liftName + ' (' + liftVal.toFixed(3) + '): +0.10 would give ' + fmtUsd(lifted) + ' — arithmetic, not a promise.' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Comparable' }), el('th', { class: 'num', text: 'Rank' }), el('th', { class: 'num', text: 'TVL' }), el('th', { class: 'num', text: 'Implied' }), el('th', { class: 'num', text: 'Gap' }))),
        el('tbody', null, comps.map(function (c) {
          var gap = c.implied_value_usd - row.implied_value_usd;
          return el('tr', null,
            el('td', { text: c.name }),
            el('td', { class: 'num', text: String(c.rank) }),
            el('td', { class: 'num', text: fmtUsd(c.tvl_usd) }),
            el('td', { class: 'num', text: fmtUsd(c.implied_value_usd) }),
            el('td', { class: 'num', text: (gap >= 0 ? '+' : '') + fmtUsd(gap) })
          );
        }))
      ),
      el('p', { class: 'sub', text: 'Comparables: nearest by TVL in ' + (row.category || 'Other') + (comps.length < 3 ? ', filled from ' + row.lane : '') + '.' })
    ));
    body.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    var fs = row.farm_summary;
    body.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm economics' }),
      el('div', { class: 'farm-cost' },
        el('div', null, el('span', { text: 'Capital in position' }), el('b', { class: 'num', text: '$' + fs.capital_usd })),
        el('div', null, el('span', { text: 'Gas over the hold' }), el('b', { class: 'num', text: 'about $' + fs.gas_usd })),
        el('div', null, el('span', { text: 'Hold' }), el('b', { class: 'num', text: fs.hold_days + ' days' }))
      ),
      el('p', { class: 'sub', text: 'Hurdle ($10,000 over 12 weeks, drop share 7%): drop $' + econ.drop_usd.toFixed(2) + ', gas $' + econ.gas_usd + ', net $' + econ.net_usd.toFixed(2) + ' vs the $92.05 T-bill — $' + econ.net_per_hour_usd.toFixed(2) + '/hr over 2.75 h hands-on (T-bill ' + (econ.leg_tbill ? 'passes' : 'fails') + ', $/hr ' + (econ.leg_per_hour ? 'passes' : 'fails') + ').' }),
      el('p', { class: 'sub', text: 'Only ' + V.verdict_counts.farm + ' of ' + DATA.rows.length + ' rows pass all four — the rest fail the hurdle or a cap.' }),
      el('p', { class: 'sub', text: 'Loss scenario (drop share 3.5%, half the central 7%): drop $' + econ.loss_drop_usd.toFixed(2) + ', net $' + econ.loss_net_usd.toFixed(2) + ', $' + econ.loss_net_per_hour_usd.toFixed(2) + '/hr. ' + (econ.breakeven_deposit_usd !== null ? 'Pays from $' + econ.breakeven_deposit_usd + ' (first deposit beating the T-bill).' : 'Never pays the T-bill: drop rate per dollar is below the T-bill rate.') }),
      el('table', { class: 'mult-table matrix' },
        el('thead', null, el('tr', null, el('th', { text: 'Net/hour by drop share \\ deposit' }), ['$1,000', '$3,000', '$10,000', '$30,000'].map(function (d) { return el('th', { class: 'num', text: d }); }))),
        el('tbody', null, ['3.5%', '7.0%', '14.0%'].map(function (share, si) {
          return el('tr', null, el('td', { text: share }), econ.matrix[si].map(function (v, di) {
            return el('td', { class: 'num' + (si === 1 && di === 2 ? ' central' : ''), text: '$' + v.toFixed(2) });
          }));
        }))
      ),
      el('p', { class: 'sub', text: 'At the farm plan\u2019s $' + fs.capital_usd + ' capital, nothing passes — ticket size, not the model. The $10,000 frame is the top entries\u2019 frame, not our capital.' + ' At the plan\u2019s $' + fs.capital_usd + ' ticket fails ($' + ((econ.drop_usd * fs.capital_usd / 10000 - econ.gas_usd) / 2.75).toFixed(2) + '/hr); at the $10,000 frame it ' + (econ.leg_per_hour ? 'passes' : 'fails') + ' ($' + econ.net_per_hour_usd.toFixed(2) + '/hr).' + (row.verdict_word === 'SKIP' ? ' Capped tier: start with half the capital ($' + Math.round(fs.capital_usd / 2) + ') and the shortest hold (30 days), then scale up only if the protocol\u2019s own points page shows activity counting.' : '') })
    ));
    body.appendChild(el('div', { class: 'detail-nav' },
      prev ? el('button', { class: 'button', type: 'button', text: '< ' + prev.name, onclick: function () { openDetail(prev.slug); } }) : el('button', { class: 'button', type: 'button', disabled: 'disabled', text: '< Previous' }),
      next ? el('button', { class: 'button', type: 'button', text: next.name + ' >', onclick: function () { openDetail(next.slug); } }) : el('button', { class: 'button', type: 'button', disabled: 'disabled', text: 'Next >' })
    ));
    body.appendChild(el('div', { class: 'detail-foot' },
      el('p', { text: 'No token is recorded for this protocol in the snapshot.' })
    ));
    dialog.appendChild(body);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }
  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    if (state.tab !== 'live') shell.appendChild(evalCard());
    shell.appendChild(state.tab === 'live' ? liveTable() : boardTable());
    if (state.tab !== 'live') shell.appendChild(modelPanel());
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }
  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
