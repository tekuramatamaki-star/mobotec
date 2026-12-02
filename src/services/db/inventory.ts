/**
 * Inventory & IMEI DB service (module: inventory + device IMEI).
 */
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { logActivity } from "./activity";
import { searchVariants } from "./search";
import {
  ServiceError,
  paginate,
} from "./types";
import type { Paginated } from "./types";
import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface InventoryMovementDto {
  id: string;
  productId: string;
  type: string;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string | null;
  adminUsername: string;
  adminRole: string;
  createdAt: string;
}

export interface DeviceImeiDto {
  id: string;
  productId: string | null;
  imei: string;
  serialNumber: string | null;
  model: string | null;
  color: string | null;
  status: string;
  entryDate: string;
  notes: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Stock summary
// ---------------------------------------------------------------------------

export async function getStockSummary(): Promise<{
  totalProducts: number;
  totalStock: number;
  lowStockCount: number;
  outOfStockCount: number;
}> {
  const prisma = getPrisma();
  const products = await prisma.product.findMany({
    where: { deletedAt: null },
    select: { id: true, stock: true, lowStockThreshold: true },
  });
  const lowStockCount = products.filter(
    (p) => p.stock <= p.lowStockThreshold && p.stock > 0
  ).length;
  const outOfStockCount = products.filter((p) => p.stock === 0).length;
  return {
    totalProducts: products.length,
    totalStock: products.reduce((sum, p) => sum + p.stock, 0),
    lowStockCount,
    outOfStockCount,
  };
}

// ---------------------------------------------------------------------------
// Inventory movements (audit trail)
// ---------------------------------------------------------------------------

export const _listMovementsQuerySchema = z.object({
  productId: z.string().cuid().optional(),
  type: z.enum(["INITIAL", "IN", "OUT", "ADJUSTMENT"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListMovementsInput = z.infer<typeof _listMovementsQuerySchema>;

export async function listInventoryMovements(
  input: ListMovementsInput
): Promise<Paginated<InventoryMovementDto>> {
  const prisma = getPrisma();
  const { productId, type, page, pageSize } = input;

  const where: Prisma.InventoryMovementWhereInput = {};
  if (productId) where.productId = productId;
  if (type) where.type = type;

  const [items, total] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        admin: { select: { username: true, role: true } },
      },
    }),
    prisma.inventoryMovement.count({ where }),
  ]);

  return paginate(
    items.map((m) => ({
      id: m.id,
      productId: m.productId,
      type: m.type,
      quantityChange: m.quantityChange,
      previousStock: m.previousStock,
      newStock: m.newStock,
      reason: m.reason,
      adminUsername: m.admin.username,
      adminRole: m.admin.role,
      createdAt: m.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize
  );
}

// ---------------------------------------------------------------------------
// Stock adjustment (atomic: update Product.stock + create InventoryMovement)
// ---------------------------------------------------------------------------

export const _createMovementSchema = z.object({
  productId: z.string().cuid(),
  type: z.enum(["INITIAL", "IN", "OUT", "ADJUSTMENT"]),
  quantityChange: z.number().int(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export type CreateMovementInput = z.infer<typeof _createMovementSchema>;

export async function createInventoryMovement(
  input: CreateMovementInput,
  adminId: string
): Promise<InventoryMovementDto> {
  const prisma = getPrisma();
  const { productId, type, quantityChange, reason } = input;

  // Validate quantityChange sign matches type
  if (type === "OUT" && quantityChange >= 0) {
    throw new ServiceError("خروج از انبار باید مقدار منفی داشته باشد", "INVALID_QUANTITY");
  }
  if ((type === "IN" || type === "INITIAL") && quantityChange <= 0) {
    throw new ServiceError("ورود به انبار باید مقدار مثبت داشته باشد", "INVALID_QUANTITY");
  }

  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId, deletedAt: null },
      select: { id: true, stock: true, name: true },
    });

    if (!product) {
      throw new ServiceError("محصول یافت نشد", "PRODUCT_NOT_FOUND");
    }

    const previousStock = product.stock;
    const newStock = previousStock + quantityChange;

    if (newStock < 0) {
      throw new ServiceError("موجودی نمی‌تواند منفی شود", "INSUFFICIENT_STOCK");
    }

    // Update product stock
    await tx.product.update({
      where: { id: productId },
      data: { stock: newStock },
    });

    // Create movement record
    const movement = await tx.inventoryMovement.create({
      data: {
        productId,
        type,
        quantityChange,
        previousStock,
        newStock,
        reason: reason ?? null,
        adminId,
      },
      include: { admin: { select: { username: true, role: true } } },
    });

    return movement;
  });

  await logActivity({
    adminId,
    action: "CREATE",
    module: "products",
    entityId: productId,
    after: { type, quantityChange, previousStock: result.previousStock, newStock: result.newStock },
  });

  return {
    id: result.id,
    productId: result.productId,
    type: result.type,
    quantityChange: result.quantityChange,
    previousStock: result.previousStock,
    newStock: result.newStock,
    reason: result.reason,
    adminUsername: result.admin.username,
    adminRole: result.admin.role,
    createdAt: result.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Device IMEI management
// ---------------------------------------------------------------------------

export const _imeiListQuerySchema = z.object({
  productId: z.string().cuid().optional(),
  status: z.enum(["IN_STOCK", "RESERVED", "SOLD", "DEFECTIVE"]).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListImeiInput = z.infer<typeof _imeiListQuerySchema>;

export async function listDeviceImeis(
  input: ListImeiInput
): Promise<Paginated<DeviceImeiDto>> {
  const prisma = getPrisma();
  const { productId, status, search, page, pageSize } = input;

  const where: Prisma.DeviceImeiWhereInput = {};
  if (productId) where.productId = productId;
  if (status) where.status = status;
  if (search) {
    const variants = searchVariants(search);
    where.OR = [
      { imei: { contains: variants[0], mode: "insensitive" } },
      { serialNumber: { contains: variants[0], mode: "insensitive" } },
      { model: { contains: variants[0], mode: "insensitive" } },
    ];
    if (variants.length > 1) {
      where.OR = variants.flatMap((v) => [
        { imei: { contains: v, mode: "insensitive" } },
        { serialNumber: { contains: v, mode: "insensitive" } },
        { model: { contains: v, mode: "insensitive" } },
      ]);
    }
  }

  const [items, total] = await Promise.all([
    prisma.deviceImei.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { product: { select: { id: true, name: true, sku: true } } },
    }),
    prisma.deviceImei.count({ where }),
  ]);

  return paginate(
    items.map((i) => ({
      id: i.id,
      productId: i.productId,
      imei: i.imei,
      serialNumber: i.serialNumber,
      model: i.model,
      color: i.color,
      status: i.status,
      entryDate: i.entryDate.toISOString(),
      notes: i.notes,
      createdAt: i.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize
  );
}

export const _createImeiSchema = z.object({
  productId: z.string().cuid().optional(),
  imei: z
    .string()
    .trim()
    .transform((v) => v.replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 0x30)))
    .refine((v) => /^\d{15}$/.test(v), "IMEI باید دقیقاً ۱۵ رقم عددی باشد"),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  model: z.string().trim().max(100).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  storage: z.string().trim().max(50).optional().nullable(),
  entryDate: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type CreateImeiInput = z.infer<typeof _createImeiSchema>;

export async function createDeviceImei(
  input: CreateImeiInput,
  adminId: string
): Promise<DeviceImeiDto> {
  const prisma = getPrisma();

  // Check IMEI uniqueness
  const existing = await prisma.deviceImei.findUnique({
    where: { imei: input.imei },
    select: { id: true },
  });
  if (existing) {
    throw new ServiceError("این IMEI قبلاً ثبت شده است", "IMEI_EXISTS");
  }

  // If productId provided, verify it exists
  if (input.productId) {
    const product = await prisma.product.findUnique({
      where: { id: input.productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new ServiceError("محصول یافت نشد", "PRODUCT_NOT_FOUND");
    }
  }

const createData: Prisma.DeviceImeiUncheckedCreateInput = {
      imei: input.imei,
      serialNumber: input.serialNumber ?? null,
      model: input.model ?? null,
      color: input.color ?? null,
      storage: input.storage ?? null,
      entryDate: input.entryDate ?? new Date(),
      notes: input.notes ?? null,
    } as Prisma.DeviceImeiUncheckedCreateInput;

    if (input.productId) {
      createData.productId = input.productId;
    }

    const imei = await prisma.deviceImei.create({
      data: createData,
      include: { product: { select: { id: true, name: true, sku: true } } },
    });

  await logActivity({
    adminId,
    action: "CREATE",
    module: "products",
    entityId: imei.id,
    after: { imei: input.imei, productId: input.productId, status: "IN_STOCK" },
  });

  return {
    id: imei.id,
    productId: imei.productId,
    imei: imei.imei,
    serialNumber: imei.serialNumber,
    model: imei.model,
    color: imei.color,
    status: imei.status,
    entryDate: imei.entryDate.toISOString(),
    notes: imei.notes,
    createdAt: imei.createdAt.toISOString(),
  };
}

export const _updateImeiSchema = z.object({
  productId: z.string().cuid().optional().nullable(),
  status: z.enum(["IN_STOCK", "RESERVED", "SOLD", "DEFECTIVE"]).optional(),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  model: z.string().trim().max(100).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  storage: z.string().trim().max(50).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type UpdateImeiInput = z.infer<typeof _updateImeiSchema>;

export async function updateDeviceImei(
  id: string,
  input: UpdateImeiInput,
  adminId: string
): Promise<DeviceImeiDto> {
  const prisma = getPrisma();

  const existing = await prisma.deviceImei.findUnique({
    where: { id },
    select: { id: true, imei: true, productId: true, status: true },
  });
  if (!existing) {
    throw new ServiceError("IMEI یافت نشد", "IMEI_NOT_FOUND");
  }

  // If productId is being changed, verify new product exists
  if (input.productId !== undefined && input.productId !== null) {
    const product = await prisma.product.findUnique({
      where: { id: input.productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new ServiceError("محصول یافت نشد", "PRODUCT_NOT_FOUND");
    }
  }

  const updated = await prisma.deviceImei.update({
    where: { id },
    data: {
      productId: input.productId ?? undefined,
      status: input.status,
      serialNumber: input.serialNumber ?? undefined,
      model: input.model ?? undefined,
      color: input.color ?? undefined,
      storage: input.storage ?? undefined,
      notes: input.notes ?? undefined,
    },
    include: { product: { select: { id: true, name: true, sku: true } } },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "products",
    entityId: id,
    before: { imei: existing.imei, productId: existing.productId, status: existing.status },
    after: { ...input, imei: updated.imei },
  });

  return {
    id: updated.id,
    productId: updated.productId,
    imei: updated.imei,
    serialNumber: updated.serialNumber,
    model: updated.model,
    color: updated.color,
    status: updated.status,
    entryDate: updated.entryDate.toISOString(),
    notes: updated.notes,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteDeviceImei(id: string, adminId: string): Promise<void> {
  const prisma = getPrisma();

  const existing = await prisma.deviceImei.findUnique({
    where: { id },
    select: { id: true, imei: true, productId: true },
  });
  if (!existing) {
    throw new ServiceError("IMEI یافت نشد", "IMEI_NOT_FOUND");
  }

  await prisma.deviceImei.delete({ where: { id } });

  await logActivity({
    adminId,
    action: "DELETE",
    module: "products",
    entityId: id,
    before: { imei: existing.imei, productId: existing.productId },
  });
}

export async function getDeviceImeiById(id: string): Promise<DeviceImeiDto | null> {
  const prisma = getPrisma();
  const imei = await prisma.deviceImei.findUnique({
    where: { id },
    include: { product: { select: { id: true, name: true, sku: true } } },
  });
  if (!imei) return null;
  return {
    id: imei.id,
    productId: imei.productId,
    imei: imei.imei,
    serialNumber: imei.serialNumber,
    model: imei.model,
    color: imei.color,
    status: imei.status,
    entryDate: imei.entryDate.toISOString(),
    notes: imei.notes,
    createdAt: imei.createdAt.toISOString(),
  };
}