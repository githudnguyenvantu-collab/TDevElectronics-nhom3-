using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TDevElectronics.Helpers;
using TDevElectronics.Models.Enums;
using TDevElectronics.Services;

namespace TDevElectronics.Controllers
{
    /// <summary>
    /// Theo dõi đơn hàng (order-track.js): trả JSON đơn thật của người đang đăng nhập (kèm dòng hàng, thanh toán, địa chỉ, trạng thái hủy)
    /// và nhận yêu cầu hủy qua fetch. Dùng chung IOrderService với trang /Account/Orders nên mọi luật hủy đơn giữ nguyên.
    /// </summary>
    public partial class AccountController
    {
        // GET /Account/OrdersData
        [Authorize, HttpGet]
        public async Task<IActionResult> OrdersData([FromServices] IOrderService orders)
        {
            var uid = CurrentUserId;
            var list = await orders.GetForUserAsync(uid);
            var result = new List<object>();
            foreach (var v in list.Take(40))
            {
                var o = await orders.GetDetailAsync(v.Order.Id);
                if (o is null || o.UserId != uid) continue;
                result.Add(new
                {
                    code = o.Code,
                    created = DateTime.SpecifyKind(o.CreatedAt, DateTimeKind.Utc).ToString("o"),
                    updated = o.UpdatedAt is null ? null : DateTime.SpecifyKind(o.UpdatedAt.Value, DateTimeKind.Utc).ToString("o"),
                    status = o.Status.ToString(),
                    usd = o.Total,
                    vnd = Money.ToVnd(o.Total),
                    payMethod = o.Payment.DisplayName(),
                    payStatus = o.PaymentStatus,
                    ship = o.ShippingAddress,
                    receiver = o.CustomerName,
                    phone = o.Phone,
                    items = o.Items.Select(i => new
                    {
                        name = i.ProductName,
                        sku = i.Sku,
                        qty = i.Quantity,
                        usd = i.LineTotal,
                        vnd = Money.ToVnd(i.LineTotal)
                    }),
                    cancelPending = v.HasPendingCancel,
                    canCancel = v.CustomerCanCancel,
                    cancelReason = v.CancelReason,
                    rejectReason = v.RejectReason,
                    cancelledBy = o.CancelledBy
                });
            }
            return Json(new { ok = true, orders = result });
        }

        public sealed class CancelJsonModel { public string? OrderId { get; set; } public string? Reason { get; set; } }

        // POST /Account/CancelJson {orderId, reason}: khách gửi yêu cầu hủy, admin duyệt sau (RequestCancelAsync tự kiểm tra chủ đơn và trạng thái)
        [Authorize, HttpPost, ValidateAntiForgeryToken]
        public async Task<IActionResult> CancelJson([FromBody] CancelJsonModel? m, [FromServices] IOrderService orders)
        {
            if (m is null || string.IsNullOrWhiteSpace(m.OrderId) || string.IsNullOrWhiteSpace(m.Reason))
                return BadRequest(new { ok = false, message = "Missing order or reason." });
            var r = await orders.RequestCancelAsync(m.OrderId.Trim().ToUpperInvariant(), CurrentUserId, m.Reason.Trim());
            return Json(new { ok = r.Ok, message = r.Message });
        }
    }
}
