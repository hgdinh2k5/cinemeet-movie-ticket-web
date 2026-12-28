import { voucherFactory } from '../../patterns/decorator/voucherDecorator.js';
import { formatVnd } from '../core/nlu/textNormalizer.js';

export const calculateCinemaQuote = ({
  basePrice = 0,
  ticketCount = 0,
  combos = [],
  voucher = null,
} = {}) => {
  const safeBasePrice = Math.max(0, Number(basePrice) || 0);
  const safeTicketCount = Math.max(0, Number(ticketCount) || 0);
  const ticketSubtotal = safeBasePrice * safeTicketCount;

  const comboDetails = [];
  let comboSubtotal = 0;

  for (const item of combos || []) {
    const qty = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice ?? item.price) || 0;
    if (qty <= 0) continue;
    const totalPrice = qty * unitPrice;
    comboSubtotal += totalPrice;
    comboDetails.push({
      comboId: String(item.comboId || item.id || ''),
      name: item.name || 'Combo',
      imageUrl: item.imageUrl || null,
      quantity: qty,
      unitPrice,
      totalPrice,
    });
  }

  const subtotal = ticketSubtotal + comboSubtotal;
  let discountedTickets = ticketSubtotal;
  let discountAmount = 0;
  const notes = [];

  if (voucher && voucher.code && safeTicketCount > 0) {
    const minOrder = Number(voucher.minimumOrderAmount ?? voucher.minOrderValue ?? 0);
    if (ticketSubtotal >= minOrder) {
      const component = voucherFactory.createVoucherComponent({
        voucherType: voucher.voucherType || voucher.discountType,
        discountPercent: voucher.discountPercent ?? voucher.discountValue,
        buyQuantity: voucher.buyQuantity,
        freeQuantity: voucher.freeQuantity,
        minTickets: voucher.minTickets,
        maxDiscountAmount: voucher.maxDiscountAmount,
        minimumOrderAmount: minOrder,
      });
      discountedTickets = Math.max(0, Math.round(component.calculatePrice(ticketSubtotal, safeTicketCount)));
      discountAmount = Math.max(0, ticketSubtotal - discountedTickets);
      if (discountAmount > 0) {
        notes.push(`Đã tạm tính giảm ${formatVnd(discountAmount)} từ mã ${voucher.code}.`);
      }
    } else {
      notes.push(
        `Mã ${voucher.code} yêu cầu tiền vé tối thiểu ${formatVnd(minOrder)} (chưa áp dụng được).`
      );
    }
  }

  const total = Math.max(0, discountedTickets + comboSubtotal);
  const lines = [];
  if (safeTicketCount > 0) {
    lines.push(`${safeTicketCount} x vé (${formatVnd(safeBasePrice)}) = ${formatVnd(ticketSubtotal)}`);
  }
  for (const c of comboDetails) {
    lines.push(`${c.quantity} x ${c.name} (${formatVnd(c.unitPrice)}) = ${formatVnd(c.totalPrice)}`);
  }
  if (discountAmount > 0 && voucher?.code) {
    lines.push(`Giảm giá (${voucher.code}): -${formatVnd(discountAmount)}`);
  }

  return {
    ticketSubtotal,
    comboSubtotal,
    subtotal,
    discountAmount,
    estimatedTotal: total,
    total,
    comboDetails,
    lines,
    notes,
  };
};
