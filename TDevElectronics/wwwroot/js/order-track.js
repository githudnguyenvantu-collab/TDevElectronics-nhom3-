/* order-track.js: theo dõi đơn hàng trực quan trong trang Tài khoản.
 * - Danh sách đơn dạng thẻ, có tab phân loại theo trạng thái (kèm số lượng), tìm kiếm và sắp xếp.
 * - Bấm vào đơn mở khung chi tiết: hành trình giao hàng có xe tải chạy, mốc thời gian, sản phẩm, thanh toán, địa chỉ.
 * - Gửi yêu cầu hủy thật lên server (POST /Account/CancelJson), dữ liệu đơn lấy từ GET /Account/OrdersData.
 * Nếu không tải được dữ liệu thì giữ nguyên bảng cũ (#ot-fb). Mọi chữ hiển thị đều được escape. */
(function () {
  'use strict';
  var mount = document.getElementById('ot'); if (!mount) return;
  var fb = document.getElementById('ot-fb');

  var LANG = function () { try { var l = localStorage.getItem('tdev-lang'); if (l === 'vi' || l === 'en') return l; } catch (e) { } return /^vi/i.test(navigator.language || '') ? 'vi' : 'en'; };
  var L = function (vi, en) { return LANG() === 'vi' ? vi : en; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nz = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };
  var toast = function (m) { try { if (window.TDEV_API && window.TDEV_API.toast) return window.TDEV_API.toast(m); } catch (e) { } };

  var svg = function (p, c) { return '<svg class="' + (c || 'ot-i') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    box: '<path d="M3.5 8L12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8L12 12.5 20.5 8M12 12.5v8"/>',
    truck: '<path d="M2.5 6.5h12v10h-12zM14.5 10h4l3 3v3.5h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    home: '<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    bag: '<path d="M5 8h14l-1 12H6zM9 8V6.5a3 3 0 016 0V8"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 000-6H9a3 3 0 010-6h6.5"/>',
    rows: '<path d="M4 7h16M4 12h16M4 17h16"/>'
  };
  var ico = function (n, c) { return svg(IC[n] || IC.box, c); };

  /* ---------- trạng thái ---------- */
  var ST = {
    Pending: { cur: 1, pct: 12, vi: 'Chờ xử lý', en: 'Pending', ic: 'clock' },
    Processing: { cur: 2, pct: 38, vi: 'Đang xử lý', en: 'Processing', ic: 'box' },
    Shipped: { cur: 3, pct: 68, vi: 'Đang giao', en: 'Shipped', ic: 'truck' },
    Delivered: { cur: 5, pct: 100, vi: 'Đã giao', en: 'Delivered', ic: 'check' },
    Cancelled: { cur: -1, pct: 0, vi: 'Đã hủy', en: 'Cancelled', ic: 'x' }
  };
  var STEPS = [
    ['Đã đặt hàng', 'Order placed', 'TDev đã ghi nhận đơn hàng của bạn', 'We received your order', 'clock'],
    ['Xác nhận đơn', 'Confirmation', 'Kiểm tra thông tin đơn và thanh toán', 'Checking your order and payment', 'check'],
    ['Đóng gói', 'Packing', 'Chuẩn bị và đóng gói sản phẩm', 'Preparing and packing your items', 'box'],
    ['Vận chuyển', 'Shipping', 'Đơn vị vận chuyển đang giao hàng', 'Your package is on its way', 'truck'],
    ['Đã giao', 'Delivered', 'Giao hàng thành công', 'Delivered successfully', 'home']
  ];
  var stM = function (s) { return ST[s] || ST.Pending; };
  var stName = function (s) { var m = stM(s); return LANG() === 'vi' ? m.vi : m.en; };
  var stepState = function (i, cur) { return i < cur ? 'done' : i === cur ? 'now' : 'todo'; };
  var TABS = [['all', 'Tất cả', 'All'], ['Pending', 'Chờ xử lý', 'Pending'], ['Processing', 'Đang xử lý', 'Processing'], ['Shipped', 'Đang giao', 'Shipped'], ['Delivered', 'Đã giao', 'Delivered'], ['Cancelled', 'Đã hủy', 'Cancelled'], ['req', 'Yêu cầu hủy', 'Cancel requests']];
  var REASONS = [['Đặt nhầm sản phẩm', 'Ordered by mistake'], ['Muốn đổi địa chỉ giao hàng', 'Want to change the delivery address'], ['Tìm được giá tốt hơn', 'Found a better price'], ['Thời gian giao hàng quá lâu', 'Delivery takes too long'], ['Khác', 'Other']];

  /* ---------- định dạng ---------- */
  var money = function (o) { return LANG() === 'vi' ? Math.round(o.vnd).toLocaleString('vi-VN') + ' VNĐ' : '$' + Number(o.usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var dFmt = function (iso, withTime) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var o = { day: '2-digit', month: 'short', year: 'numeric' }; if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return d.toLocaleString(LANG() === 'vi' ? 'vi-VN' : 'en-GB', o);
  };
  var eta = function (o) {
    var d = new Date(o.created); if (isNaN(d)) return '';
    var a = new Date(d.getTime() + 3 * 864e5), b = new Date(d.getTime() + 4 * 864e5);
    var f = function (x) { return x.toLocaleDateString(LANG() === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short' }); };
    return f(a) + ' – ' + f(b);
  };
  var count = function (n) { return n + ' ' + (LANG() === 'vi' ? 'sản phẩm' : (n === 1 ? 'item' : 'items')); };
  var itemsN = function (o) { return (o.items || []).reduce(function (t, i) { return t + (+i.qty || 0); }, 0); };

  /* ---------- trạng thái giao diện ---------- */
  var orders = [], filter = 'all', q = '', sort = 'new', openCode = null, lastJson = '', loaded = false;
  var KEY = 'tdev-ot-open', expanded = {}, hadStore = false;
  try { var st0 = sessionStorage.getItem(KEY); if (st0 != null) { expanded = JSON.parse(st0) || {}; hadStore = true; } } catch (e) { }
  var saveOpen = function () { try { sessionStorage.setItem(KEY, JSON.stringify(expanded)); } catch (e) { } };

  function counts() {
    var c = { all: orders.length, Pending: 0, Processing: 0, Shipped: 0, Delivered: 0, Cancelled: 0, req: 0 };
    orders.forEach(function (o) { if (c[o.status] != null) c[o.status]++; if (o.cancelPending) c.req++; });
    return c;
  }
  function visible() {
    var k = nz(q.trim());
    var l = orders.filter(function (o) {
      if (filter === 'req' ? !o.cancelPending : (filter !== 'all' && o.status !== filter)) return false;
      if (!k) return true;
      return nz(o.code).indexOf(k) >= 0 || (o.items || []).some(function (i) { return nz(i.name).indexOf(k) >= 0; });
    });
    l.sort(function (a, b) {
      if (sort === 'old') return new Date(a.created) - new Date(b.created);
      if (sort === 'high') return b.vnd - a.vnd;
      return new Date(b.created) - new Date(a.created);
    });
    return l;
  }

  /* ---------- thẻ đơn ---------- */
  function mini(o) {
    if (o.status === 'Cancelled')
      return '<div class="ot-cx">' + ico('x') + '<span>' + esc(L('Đơn hàng đã được hủy', 'This order was cancelled')) + (o.cancelledBy ? ' · ' + esc(o.cancelledBy === 'Admin' ? L('bởi TDev', 'by TDev') : L('theo yêu cầu của bạn', 'at your request')) : '') + '</span></div>';
    var cur = stM(o.status).cur;
    return '<ol class="ot-mini">' + STEPS.map(function (s, i) {
      return '<li class="' + stepState(i, cur) + '"><span></span><small>' + esc(s[LANG() === 'vi' ? 0 : 1]) + '</small></li>';
    }).join('') + '</ol>';
  }
  function card(o, i) {
    var first = (o.items && o.items[0]) ? o.items[0].name : '';
    var more = (o.items || []).length - 1;
    var open = !!expanded[o.code], m = stM(o.status);
    return '<article class="ot-c s-' + esc(o.status) + (open ? ' open' : '') + '" data-code="' + esc(o.code) + '" style="--i:' + Math.min(i, 8) + '">' +
      '<div class="ot-ch" role="button" tabindex="0" data-t aria-expanded="' + open + '" aria-label="' + esc(o.code) + '">' +
      '<span class="ot-ico">' + ico(m.ic) + '</span>' +
      '<div class="ot-id"><b>' + esc(o.code) + '</b><small>' + esc(dFmt(o.created)) + (first ? ' · ' + esc(first) + (more > 0 ? ' +' + more : '') : '') + '</small></div>' +
      '<span class="ot-pill s-' + esc(o.status) + '">' + esc(stName(o.status)) + '</span>' +
      '<b class="ot-ctot">' + esc(money(o)) + '</b>' +
      '<span class="ot-chev" aria-hidden="true">' + ico('chev') + '</span></div>' +
      (o.status === 'Cancelled' ? '' : '<div class="ot-bar2" aria-hidden="true"><i style="width:' + m.pct + '%"></i></div>') +
      '<div class="ot-cb"><div class="ot-ci">' +
      '<p class="ot-sum">' + (first ? '<b>' + esc(first) + '</b>' + (more > 0 ? ' <em>+' + more + ' ' + esc(L('sản phẩm khác', 'more')) + '</em>' : '') : '') + '</p>' +
      mini(o) +
      '<div class="ot-cf"><div class="ot-tot"><small>' + esc(L('Tổng cộng', 'Total')) + '</small><b>' + esc(money(o)) + '</b></div>' +
      '<div class="ot-act">' +
      (o.cancelPending ? '<span class="ot-chip">' + esc(L('Đã gửi yêu cầu hủy', 'Cancel requested')) + '</span>' : '') +
      (o.canCancel && !o.cancelPending ? '<button type="button" class="bo rd ot-b" data-a="cancel">' + esc(L('Hủy đơn', 'Cancel')) + '</button>' : '') +
      '<button type="button" class="bt ot-b" data-a="track">' + ico('truck', 'ot-i sm') + esc(L('Theo dõi đơn', 'Track order')) + '</button></div></div>' +
      '</div></div></article>';
  }
  function allOpen(l) { return l.length > 0 && l.every(function (o) { return expanded[o.code]; }); }

  function render() {
    if (!loaded) return;
    var c = counts(), l = visible();
    var tabs = TABS.filter(function (t) { return t[0] !== 'req' || c.req > 0 || filter === 'req'; }).map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (filter === t[0]) + '" class="ot-tab' + (filter === t[0] ? ' on' : '') + '" data-f="' + t[0] + '">' + esc(LANG() === 'vi' ? t[1] : t[2]) + '<i>' + (c[t[0]] || 0) + '</i></button>';
    }).join('');
    var empty = orders.length === 0
      ? '<div class="ot-empty">' + ico('bag', 'ot-i xl') + '<b>' + esc(L('Bạn chưa có đơn hàng nào', 'No orders yet')) + '</b><p>' + esc(L('Khi bạn đặt hàng, đơn sẽ xuất hiện ở đây để theo dõi.', 'Once you place an order, it will show up here so you can track it.')) + '</p><a class="bt" href="/Shop">' + esc(L('Xem sản phẩm', 'Browse products')) + '</a></div>'
      : '<div class="ot-empty">' + ico('search', 'ot-i xl') + '<b>' + esc(L('Không có đơn nào phù hợp', 'No matching orders')) + '</b><p>' + esc(L('Thử chọn mục khác hoặc đổi từ khóa tìm kiếm.', 'Try another category or a different search.')) + '</p></div>';
    var keep = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('ot-q');
    mount.innerHTML =
      '<div class="ot-tools"><div class="ot-tabs" role="tablist">' + tabs + '</div>' +
      '<div class="ot-bar"><label class="ot-find">' + ico('search') + '<input class="ot-q" type="search" value="' + esc(q) + '" placeholder="' + esc(L('Tìm theo mã đơn hoặc sản phẩm', 'Search by order code or product')) + '" aria-label="' + esc(L('Tìm đơn hàng', 'Search orders')) + '"></label>' +
      '<select class="ot-sort" aria-label="' + esc(L('Sắp xếp', 'Sort')) + '">' +
      [['new', 'Mới nhất', 'Newest first'], ['old', 'Cũ nhất', 'Oldest first'], ['high', 'Giá trị cao nhất', 'Highest total']].map(function (s) { return '<option value="' + s[0] + '"' + (sort === s[0] ? ' selected' : '') + '>' + esc(LANG() === 'vi' ? s[1] : s[2]) + '</option>'; }).join('') +
      '</select>' + (l.length > 1 ? '<button type="button" class="ot-all" data-all>' + ico(allOpen(l) ? 'chev' : 'rows', 'ot-i sm' + (allOpen(l) ? ' up' : '')) + esc(allOpen(l) ? L('Thu gọn tất cả', 'Collapse all') : L('Mở rộng tất cả', 'Expand all')) + '</button>' : '') + '</div></div>' +
      (l.length ? '<div class="ot-list">' + l.map(card).join('') + '</div>' : empty);
    if (keep) { var inp = mount.querySelector('.ot-q'); if (inp) { inp.focus(); var n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (e) { } } }
  }

  /* ---------- khung chi tiết ---------- */
  var dr = null, lastFocus = null;
  function ensureDrawer() {
    if (dr) return dr;
    dr = document.createElement('div'); dr.className = 'ot-dr'; dr.hidden = true; dr.setAttribute('data-notr', '');
    document.body.appendChild(dr);
    dr.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) return closeDrawer();
      var b = e.target.closest('[data-a]'); if (!b) return;
      var o = byCode(openCode); if (!o) return;
      if (b.dataset.a === 'cancel') cancelDlg(o);
      else if (b.dataset.a === 'cx-close') closeDlg();
      else if (b.dataset.a === 'cx-send') sendCancel(o);
    });
    dr.addEventListener('change', function (e) { if (e.target.name === 'otr') { var x = dr.querySelector('.ot-det'); if (x) x.hidden = e.target.value !== 'Khác'; } });
    return dr;
  }
  var byCode = function (c) { return orders.filter(function (o) { return o.code === c; })[0]; };

  function timeline(o) {
    var m = stM(o.status), cx = o.status === 'Cancelled';
    return '<ol class="ot-tl">' + STEPS.map(function (s, i) {
      var st = cx ? (i === 0 ? 'done' : 'todo') : stepState(i, m.cur);
      var when = i === 0 ? dFmt(o.created, true) : (st === 'now' && o.updated ? dFmt(o.updated, true) : '');
      return '<li class="' + st + '"><span class="ot-dot">' + ico(st === 'done' ? 'check' : s[4]) + '</span><div><b>' + esc(s[LANG() === 'vi' ? 0 : 1]) + '</b><p>' + esc(s[LANG() === 'vi' ? 2 : 3]) + '</p>' + (when ? '<small>' + esc(when) + '</small>' : '') + '</div></li>';
    }).join('') + (cx ? '<li class="cancel"><span class="ot-dot">' + ico('x') + '</span><div><b>' + esc(L('Đã hủy', 'Cancelled')) + '</b><p>' + esc(o.cancelReason || L('Đơn hàng đã được hủy.', 'This order was cancelled.')) + '</p>' + (o.updated ? '<small>' + esc(dFmt(o.updated, true)) + '</small>' : '') + '</div></li>' : '') + '</ol>';
  }
  function msg(o) {
    return { Pending: L('Đơn hàng đã được ghi nhận. TDev đang xác nhận đơn của bạn.', 'Your order is in. TDev is confirming it now.'),
      Processing: L('Chúng tôi đang chuẩn bị và đóng gói hàng cho bạn.', 'We are preparing and packing your items.'),
      Shipped: L('Đơn hàng đang trên đường đến bạn.', 'Your order is on its way to you.'),
      Delivered: L('Đã giao thành công. Cảm ơn bạn đã mua sắm tại TDev!', 'Delivered. Thank you for shopping with TDev!'),
      Cancelled: L('Đơn hàng này đã được hủy.', 'This order has been cancelled.') }[o.status] || '';
  }
  function stepper(o) {
    var cx = o.status === 'Cancelled', cur = stM(o.status).cur;
    var frac = Math.min(Math.max(cur, 0), 4) / 4 * 100;
    return '<div class="ot-st" style="--f:' + frac + '%"><div class="ot-stl"><i></i></div><ol>' + STEPS.map(function (s, i) {
      var st = stepState(i, cur);
      return '<li class="' + st + '"><span class="ot-sn">' + ico(st === 'done' ? 'check' : s[4]) + '</span><small>' + esc(s[LANG() === 'vi' ? 0 : 1]) + '</small></li>';
    }).join('') + '</ol></div>';
  }
  function sec(icon, title, inner, extra) {
    return '<section class="ot-card' + (extra ? ' ' + extra : '') + '"><h4><span class="ot-h4i">' + ico(icon, 'ot-i sm') + '</span>' + esc(title) + '</h4>' + inner + '</section>';
  }
  function drawerHTML(o) {
    var m = stM(o.status), cx = o.status === 'Cancelled', fin = o.status === 'Delivered';
    var cur = (o.items || []).length;
    var etaBox = (!cx && !fin) ? '<div class="ot-eta"><span class="ot-etai">' + ico('cal') + '</span><div><small>' + esc(L('Dự kiến giao hàng', 'Estimated delivery')) + '</small><b>' + esc(eta(o)) + '</b></div></div>' : '';
    var notes = '';
    if (o.cancelPending) notes += '<div class="ot-note a">' + ico('clock') + '<div><b>' + esc(L('Đã gửi yêu cầu hủy', 'Cancel request sent')) + '</b><p>' + esc(o.cancelReason || '') + '</p><small>' + esc(L('TDev sẽ xem xét và phản hồi sớm.', 'TDev will review it and reply soon.')) + '</small></div></div>';
    if (o.rejectReason && !cx) notes += '<div class="ot-note r">' + ico('x') + '<div><b>' + esc(L('Yêu cầu hủy bị từ chối', 'Cancel request declined')) + '</b><p>' + esc(o.rejectReason) + '</p></div></div>';
    var items = (o.items || []).map(function (i) { return '<li><span class="ot-q2">×' + esc(i.qty) + '</span><div><b>' + esc(i.name) + '</b><small>' + esc(i.sku) + '</small></div><em>' + esc(money(i)) + '</em></li>'; }).join('');
    return '<div class="ot-bd" data-close></div><aside class="ot-pn" role="dialog" aria-modal="true" aria-label="' + esc(o.code) + '" tabindex="-1">' +
      '<header><div><small>' + esc(L('Chi tiết đơn hàng', 'Order details')) + '</small><h3>' + esc(o.code) + '</h3></div><span class="ot-pill s-' + esc(o.status) + '">' + esc(stName(o.status)) + '</span><button type="button" class="ot-x" data-close aria-label="' + esc(L('Đóng', 'Close')) + '">' + ico('x') + '</button></header>' +
      '<div class="ot-body">' +
      '<div class="ot-hero s-' + esc(o.status) + '"><span class="ot-ico big">' + ico(m.ic) + '</span><div><b>' + esc(msg(o)) + '</b><small>' + esc(dFmt(o.created)) + ' · ' + esc(count(itemsN(o))) + ' · ' + esc(money(o)) + '</small></div></div>' +
      (cx ? '' : sec('route', L('Tiến trình giao hàng', 'Delivery progress'), stepper(o) + etaBox, 'ot-prog')) +
      notes +
      sec('list', L('Hành trình đơn hàng', 'Order journey'), timeline(o)) +
      sec('bag', L('Sản phẩm', 'Items') + ' (' + cur + ')', '<ul class="ot-items">' + (items || '<li class="m">' + esc(L('Chưa có dữ liệu sản phẩm cho đơn này.', 'No items recorded for this order.')) + '</li>') + '</ul>' +
        '<div class="ot-total"><span>' + esc(L('Tổng cộng (đã gồm thuế)', 'Total (incl. tax)')) + '</span><b>' + esc(money(o)) + '</b></div>') +
      '<div class="ot-info">' +
      sec('card', L('Thanh toán', 'Payment'), '<b>' + esc(o.payMethod || '') + '</b><span>' + esc(o.payStatus || '') + '</span>', 'ot-mini-card') +
      sec('pin', L('Giao đến', 'Deliver to'), '<b>' + esc(o.receiver || '') + (o.phone ? ' · ' + esc(o.phone) : '') + '</b><span>' + esc(o.ship || '') + '</span>', 'ot-mini-card') +
      '</div></div>' +
      '<footer>' + (o.canCancel && !o.cancelPending ? '<button type="button" class="bo rd" data-a="cancel">' + esc(L('Hủy đơn hàng', 'Cancel order')) + '</button>' : '') +
      '<a class="bo" href="/Home/Support">' + ico('chat', 'ot-i sm') + esc(L('Cần hỗ trợ?', 'Need help?')) + '</a><button type="button" class="bt" data-close>' + esc(L('Đóng', 'Close')) + '</button></footer></aside>';
  }
  function openDrawer(code) {
    var o = byCode(code); if (!o) return;
    ensureDrawer(); openCode = code; lastFocus = document.activeElement;
    dr.innerHTML = drawerHTML(o); dr.hidden = false;
    document.documentElement.classList.add('ot-lock');
    requestAnimationFrame(function () { dr.classList.add('open'); });
    var pn = dr.querySelector('.ot-pn'); if (pn) setTimeout(function () { try { pn.focus({ preventScroll: true }); } catch (e) { } }, 60);
    try { history.replaceState(null, '', location.pathname + location.search + '#' + code); } catch (e) { }
  }
  function closeDrawer() {
    if (!dr || dr.hidden) return;
    dr.classList.remove('open'); openCode = null;
    document.documentElement.classList.remove('ot-lock');
    setTimeout(function () { if (!dr.classList.contains('open')) { dr.hidden = true; dr.innerHTML = ''; } }, 260);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { }
  }

  /* ---------- hủy đơn ---------- */
  function cancelDlg(o) {
    ensureDrawer(); if (dr.hidden) openDrawer(o.code);
    closeDlg();
    var box = document.createElement('div'); box.className = 'ot-dlg';
    box.innerHTML = '<div class="ot-dc" role="alertdialog" aria-modal="true"><h3>' + esc(L('Hủy đơn ', 'Cancel order ')) + esc(o.code) + '?</h3>' +
      '<p class="m">' + esc(L('Hãy cho TDev biết lý do. Đơn sẽ được hủy sau khi TDev duyệt yêu cầu của bạn.', 'Tell TDev why. The order is cancelled once TDev approves your request.')) + '</p>' +
      '<div class="ot-rs">' + REASONS.map(function (r, i) { return '<label class="ot-r"><input type="radio" name="otr" value="' + esc(r[0]) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(LANG() === 'vi' ? r[0] : r[1]) + '</span></label>'; }).join('') + '</div>' +
      '<label class="fld ot-det" hidden><small>' + esc(L('Mô tả thêm (bắt buộc nếu chọn “Khác”)', 'More details (required for “Other”)')) + '</small><textarea id="ot-n" rows="3" maxlength="300"></textarea></label>' +
      '<p class="er" id="ot-er" hidden></p>' +
      '<div class="ot-df"><button type="button" class="bo" data-a="cx-close">' + esc(L('Giữ đơn hàng', 'Keep order')) + '</button><button type="button" class="bt rd" data-a="cx-send">' + esc(L('Gửi yêu cầu hủy', 'Send cancel request')) + '</button></div></div>';
    dr.querySelector('.ot-pn').appendChild(box);
  }
  function closeDlg() { if (!dr) return; var d = dr.querySelector('.ot-dlg'); if (d) d.remove(); }
  function sendCancel(o) {
    var r = dr.querySelector('input[name="otr"]:checked'), n = (dr.querySelector('#ot-n') || {}).value || '', er = dr.querySelector('#ot-er');
    var showErr = function (t) { if (er) { er.textContent = t; er.hidden = false; } };
    if (!r) return showErr(L('Hãy chọn lý do hủy.', 'Please choose a reason.'));
    n = n.trim();
    if (r.value === 'Khác' && n.length < 5) return showErr(L('Hãy ghi rõ lý do (ít nhất 5 ký tự).', 'Please describe the reason (at least 5 characters).'));
    var reason = r.value === 'Khác' ? 'Khác: ' + n : (n ? r.value + ' — ' + n : r.value);
    var btn = dr.querySelector('[data-a="cx-send"]'); if (btn) { btn.disabled = true; }
    fetch('/Account/CancelJson', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': window.TDEV_CSRF || '' }, body: JSON.stringify({ orderId: o.code, reason: reason }) })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok && j.ok, j: j }; }); })
      .then(function (x) {
        if (btn) btn.disabled = false;
        if (!x.ok) return showErr((x.j && x.j.message) || L('Không gửi được yêu cầu. Vui lòng thử lại.', 'Could not send the request. Please try again.'));
        o.cancelPending = true; o.canCancel = false; o.cancelReason = reason;
        closeDlg(); toast(L('Đã gửi yêu cầu hủy đơn ' + o.code, 'Cancel request for ' + o.code + ' sent'));
        dr.innerHTML = drawerHTML(o); dr.classList.add('open'); render();
      })
      .catch(function () { if (btn) btn.disabled = false; showErr(L('Không kết nối được máy chủ.', 'Cannot reach the server.')); });
  }

  /* ---------- tải dữ liệu ---------- */
  function load(silent) {
    return fetch('/Account/OrdersData', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) {
        var sig = JSON.stringify(j.orders || []);
        if (loaded && sig === lastJson) return;
        lastJson = sig; orders = Array.isArray(j.orders) ? j.orders : []; var firstLoad = !loaded; loaded = true;
        if (firstLoad && !hadStore && orders.length) { var nw = orders.slice().sort(function (a, b) { return new Date(b.created) - new Date(a.created); })[0]; expanded[nw.code] = true; saveOpen(); }
        mount.hidden = false; if (fb) fb.classList.add('ot-off');
        render();
        if (dr && !dr.hidden && openCode) { var o = byCode(openCode); if (o && !dr.querySelector('.ot-dlg')) { dr.innerHTML = drawerHTML(o); dr.classList.add('open'); } }
      })
      .catch(function () { if (!loaded && fb) fb.classList.remove('ot-off'); });
  }

  /* ---------- sự kiện ---------- */
  function setOpen(c, on) {
    var code = c.dataset.code; c.classList.toggle('open', on);
    var h = c.querySelector('[data-t]'); if (h) h.setAttribute('aria-expanded', on);
    if (on) expanded[code] = true; else delete expanded[code];
  }
  function syncAll() {
    var l = visible(), b = mount.querySelector('[data-all]'); if (!b) return;
    var ao = allOpen(l);
    b.innerHTML = ico(ao ? 'chev' : 'rows', 'ot-i sm' + (ao ? ' up' : '')) + esc(ao ? L('Thu gọn tất cả', 'Collapse all') : L('Mở rộng tất cả', 'Expand all'));
  }
  mount.addEventListener('click', function (e) {
    var t = e.target.closest('[data-f]'); if (t) { filter = t.dataset.f; render(); return; }
    if (e.target.closest('[data-all]')) {
      var l = visible(), on = !allOpen(l);
      l.forEach(function (o) { var el = mount.querySelector('.ot-c[data-code="' + o.code + '"]'); if (el) setOpen(el, on); });
      saveOpen(); syncAll(); return;
    }
    var c = e.target.closest('.ot-c'); if (!c) return;
    var o = byCode(c.dataset.code); if (!o) return;
    var b = e.target.closest('[data-a]');
    if (b) { openDrawer(o.code); if (b.dataset.a === 'cancel') cancelDlg(o); return; }
    if (e.target.closest('[data-t]')) { setOpen(c, !c.classList.contains('open')); saveOpen(); syncAll(); return; }
    openDrawer(o.code);
  });
  mount.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.hasAttribute && e.target.hasAttribute('data-t')) {
      e.preventDefault(); var c = e.target.closest('.ot-c'); if (c) { setOpen(c, !c.classList.contains('open')); saveOpen(); syncAll(); }
    }
  });
  mount.addEventListener('input', function (e) { if (e.target.classList.contains('ot-q')) { q = e.target.value; render(); } });
  mount.addEventListener('change', function (e) { if (e.target.classList.contains('ot-sort')) { sort = e.target.value; render(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dr && !dr.hidden) { if (dr.querySelector('.ot-dlg')) closeDlg(); else closeDrawer(); } });
  document.addEventListener('tdev-lang', function () { render(); if (dr && !dr.hidden && openCode) { var o = byCode(openCode); if (o) { dr.innerHTML = drawerHTML(o); dr.classList.add('open'); } } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(true); });
  setInterval(function () { if (!document.hidden) load(true); }, 45000);

  load().then(function () {
    var m = /^#(TD-\d+)$/i.exec(location.hash || ''); if (m && byCode(m[1].toUpperCase())) openDrawer(m[1].toUpperCase());
  });
})();
