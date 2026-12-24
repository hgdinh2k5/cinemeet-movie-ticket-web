import { VoucherType } from '../../constants/enums.js';

export class VoucherComponent {
  getDescription() {
    throw new Error('Method getDescription() must be implemented');
  }

  calculatePrice(originalPrice, ticketCount) {
    throw new Error('Method calculatePrice() must be implemented');
  }
}

export class BaseVoucher extends VoucherComponent {
  getDescription() {
    return 'Voucher gốc';
  }

  calculatePrice(originalPrice) {
    return originalPrice;
  }
}

export class VoucherDecorator extends VoucherComponent {
  constructor(wrappedVoucher) {
    super();
    this.wrappedVoucher = wrappedVoucher;
  }

  getDescription() {
    return this.wrappedVoucher.getDescription();
  }

  calculatePrice(originalPrice, ticketCount) {
    return this.wrappedVoucher.calculatePrice(originalPrice, ticketCount);
  }
}

export class PercentDiscountDecorator extends VoucherDecorator {
  constructor(wrappedVoucher, discountPercent) {
    super(wrappedVoucher);
    this.discountPercent = discountPercent;
  }

  getDescription() {
    return `${this.wrappedVoucher.getDescription()} + Giảm ${Math.floor(this.discountPercent)}%`;
  }

  calculatePrice(originalPrice, ticketCount) {
    const price = this.wrappedVoucher.calculatePrice(originalPrice, ticketCount);
    return price * (1 - this.discountPercent / 100.0);
  }
}

export class BuyNGetFreeDecorator extends VoucherDecorator {
  constructor(wrappedVoucher, buyQuantity, freeQuantity) {
    super(wrappedVoucher);
    this.buyQuantity = buyQuantity;
    this.freeQuantity = freeQuantity;
  }

  getDescription() {
    return `${this.wrappedVoucher.getDescription()} + Mua ${this.buyQuantity} tặng ${this.freeQuantity}`;
  }

  calculatePrice(originalPrice, ticketCount) {
    const price = this.wrappedVoucher.calculatePrice(originalPrice, ticketCount);
    if (ticketCount <= 0) return price;

    const pricePerTicket = price / ticketCount;
    const groupSize = this.buyQuantity + this.freeQuantity;
    const fullGroups = Math.floor(ticketCount / groupSize);
    const remainder = ticketCount % groupSize;

    const paidTickets = fullGroups * this.buyQuantity + Math.min(remainder, this.buyQuantity);
    return paidTickets * pricePerTicket;
  }
}

export class MinTicketDiscountDecorator extends VoucherDecorator {
  constructor(wrappedVoucher, minTickets, discountPercent) {
    super(wrappedVoucher);
    this.minTickets = minTickets;
    this.discountPercent = discountPercent;
  }

  getDescription() {
    return `${this.wrappedVoucher.getDescription()} + Giảm ${Math.floor(this.discountPercent)}% khi mua từ ${this.minTickets} vé`;
  }

  calculatePrice(originalPrice, ticketCount) {
    const price = this.wrappedVoucher.calculatePrice(originalPrice, ticketCount);
    if (ticketCount >= this.minTickets) {
      return price * (1 - this.discountPercent / 100.0);
    }
    return price;
  }
}

export class MaxCapPercentDiscountDecorator extends VoucherDecorator {
  constructor(wrappedVoucher, discountPercent, maxDiscountAmount, minimumOrderAmount) {
    super(wrappedVoucher);
    this.discountPercent = discountPercent;
    this.maxDiscountAmount = maxDiscountAmount;
    this.minimumOrderAmount = minimumOrderAmount;
  }

  getDescription() {
    return `${this.wrappedVoucher.getDescription()} + Giảm ${Math.floor(this.discountPercent)}% (Tối đa ${Math.floor(this.maxDiscountAmount)} VNĐ)`;
  }

  calculatePrice(originalPrice, ticketCount) {
    const price = this.wrappedVoucher.calculatePrice(originalPrice, ticketCount);

    if (price < this.minimumOrderAmount) {
      return price;
    }

    let discount = price * (this.discountPercent / 100.0);
    if (discount > this.maxDiscountAmount) {
      discount = this.maxDiscountAmount;
    }

    return price - discount;
  }
}

export class VoucherFactory {
  createVoucherComponent(voucher) {
    let component = new BaseVoucher();

    if (!voucher || !voucher.voucherType) {
      return component;
    }

    switch (voucher.voucherType) {
      case VoucherType.PERCENT_DISCOUNT:
        component = new PercentDiscountDecorator(
          component,
          voucher.discountPercent ?? 0
        );
        break;

      case VoucherType.BUY_N_GET_FREE:
        component = new BuyNGetFreeDecorator(
          component,
          voucher.buyQuantity ?? 1,
          voucher.freeQuantity ?? 1
        );
        break;

      case VoucherType.MIN_TICKET_DISCOUNT:
        component = new MinTicketDiscountDecorator(
          component,
          voucher.minTickets ?? 1,
          voucher.discountPercent ?? 0
        );
        break;

      case VoucherType.MAX_CAP_PERCENT_DISCOUNT:
        component = new MaxCapPercentDiscountDecorator(
          component,
          voucher.discountPercent ?? 0,
          voucher.maxDiscountAmount ?? Number.MAX_SAFE_INTEGER,
          voucher.minimumOrderAmount ?? 0
        );
        break;
    }

    return component;
  }
}

export const voucherFactory = new VoucherFactory();