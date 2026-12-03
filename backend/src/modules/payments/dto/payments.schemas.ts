import { z } from 'zod';

export const capturePaymentSchema = z.object({}).default({});
export const cashPaymentSchema = z.object({}).default({});
export const cancelSaleSchema = z.object({}).default({});

export type CapturePaymentInput = z.infer<typeof capturePaymentSchema>;
export type CashPaymentInput = z.infer<typeof cashPaymentSchema>;
export type CancelSaleInput = z.infer<typeof cancelSaleSchema>;
