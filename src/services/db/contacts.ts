/**
 * Contact Channels DB service.
 *
 * Full CRUD for ContactChannel with ActivityLog audit trail.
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

// Import shared types and constants
import type { ContactChannelDto } from "./contacts-types";
import {
  CONTACT_CHANNEL_TYPES,
  DISPLAY_LOCATIONS,
  CONTACT_TEMPLATE_VARIABLES,
  type ContactChannelTypeValue,
  type DisplayLocationValue,
  type ContactTemplateVariable,
} from "./contacts-types";

// Re-export for backward compatibility
export type { ContactChannelDto, ContactChannelTypeValue, DisplayLocationValue, ContactTemplateVariable };
export { CONTACT_CHANNEL_TYPES, DISPLAY_LOCATIONS, CONTACT_TEMPLATE_VARIABLES };

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

export const _contactChannelListQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: z.enum(["WHATSAPP", "INSTAGRAM", "TELEGRAM", "EITAA", "BALE", "RUBIKA", "PHONE", "OTHER"]).optional(),
  isActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListContactChannelsInput = z.infer<typeof _contactChannelListQuerySchema>;

const _createContactChannelSchema = z.object({
  name: z.string().trim().min(1, "نام کانال الزامی است").max(100, "نام نباید بیش از ۱۰۰ کاراکتر باشد"),
  type: z.enum(["WHATSAPP", "INSTAGRAM", "TELEGRAM", "EITAA", "BALE", "RUBIKA", "PHONE", "OTHER"]),
  icon: z.string().trim().max(50).optional().nullable(),
  color: z.string().trim().max(7).optional().nullable(), // hex color like #FF0000
  link: z.string().trim().url("لینک نامعتبر است").max(500).optional().nullable().or(z.literal("")),
  phoneNumber: z.string().trim().max(20).optional().nullable(),
  identifier: z.string().trim().max(100).optional().nullable(),
  messageTemplate: z.string().trim().max(2000).optional().nullable(),
  displayLocations: z.array(z.string().trim().min(1).max(50)).max(10).optional().default([]),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export type CreateContactChannelInput = z.infer<typeof _createContactChannelSchema>;

export const _updateContactChannelSchema = _createContactChannelSchema.partial();

export type UpdateContactChannelInput = z.infer<typeof _updateContactChannelSchema>;

export const _updateSortOrderSchema = z.object({
  updates: z.array(z.object({
    id: z.string().cuid(),
    sortOrder: z.number().int().min(0),
  })).min(1),
});

// ---------------------------------------------------------------------------
// List contact channels
// ---------------------------------------------------------------------------

export async function listContactChannels(
  input: ListContactChannelsInput
): Promise<Paginated<ContactChannelDto>> {
  const prisma = getPrisma();
  const { search, type, isActive, page, pageSize } = input;

  const where: Prisma.ContactChannelWhereInput = {};

  if (type) where.type = type;
  if (isActive !== undefined) where.isActive = isActive;

  if (search) {
    const variants = searchVariants(search);
    where.OR = variants.flatMap((v) => [
      { name: { contains: v, mode: "insensitive" } },
      { identifier: { contains: v, mode: "insensitive" } },
      { link: { contains: v, mode: "insensitive" } },
    ]);
  }

  const [items, total] = await Promise.all([
    prisma.contactChannel.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.contactChannel.count({ where }),
  ]);

  return paginate(
    items.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      link: c.link,
      phoneNumber: c.phoneNumber,
      identifier: c.identifier,
      messageTemplate: c.messageTemplate,
      displayLocations: c.displayLocations,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize
  );
}

// ---------------------------------------------------------------------------
// Get single contact channel
// ---------------------------------------------------------------------------

export async function getContactChannelById(id: string): Promise<ContactChannelDto | null> {
  const prisma = getPrisma();
  const channel = await prisma.contactChannel.findUnique({
    where: { id },
  });
  if (!channel) return null;
  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    icon: channel.icon,
    color: channel.color,
    link: channel.link,
    phoneNumber: channel.phoneNumber,
    identifier: channel.identifier,
    messageTemplate: channel.messageTemplate,
    displayLocations: channel.displayLocations,
    sortOrder: channel.sortOrder,
    isActive: channel.isActive,
    createdAt: channel.createdAt.toISOString(),
    updatedAt: channel.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Create contact channel
// ---------------------------------------------------------------------------

export async function createContactChannel(
  input: CreateContactChannelInput,
  adminId: string,
  ip?: string
): Promise<ContactChannelDto> {
  const prisma = getPrisma();

  // Validate type-specific required fields
  if (input.type === "PHONE" && !input.phoneNumber) {
    throw new ServiceError("شماره تلفن برای کانال تلفن الزامی است", "PHONE_REQUIRED");
  }
  if (["WHATSAPP", "TELEGRAM", "INSTAGRAM", "EITAA", "BALE", "RUBIKA"].includes(input.type) && !input.identifier && !input.link) {
    throw new ServiceError("شناسه یا لینک برای این نوع کانال الزامی است", "IDENTIFIER_REQUIRED");
  }

  const channel = await prisma.contactChannel.create({
    data: {
      name: input.name,
      type: input.type,
      icon: input.icon ?? null,
      color: input.color ?? null,
      link: input.link ?? null,
      phoneNumber: input.phoneNumber ?? null,
      identifier: input.identifier ?? null,
      messageTemplate: input.messageTemplate ?? null,
      displayLocations: input.displayLocations,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });

  await logActivity({
    adminId,
    action: "CREATE",
    module: "contacts",
    entityId: channel.id,
    after: { name: channel.name, type: channel.type, isActive: channel.isActive },
    ip,
  });

  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    icon: channel.icon,
    color: channel.color,
    link: channel.link,
    phoneNumber: channel.phoneNumber,
    identifier: channel.identifier,
    messageTemplate: channel.messageTemplate,
    displayLocations: channel.displayLocations,
    sortOrder: channel.sortOrder,
    isActive: channel.isActive,
    createdAt: channel.createdAt.toISOString(),
    updatedAt: channel.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Update contact channel
// ---------------------------------------------------------------------------

export async function updateContactChannel(
  id: string,
  input: UpdateContactChannelInput,
  adminId: string,
  ip?: string
): Promise<ContactChannelDto> {
  const prisma = getPrisma();

  const existing = await prisma.contactChannel.findUnique({
    where: { id },
    select: { id: true, name: true, type: true, isActive: true },
  });
  if (!existing) {
    throw new ServiceError("کانال تماس یافت نشد", "CONTACT_CHANNEL_NOT_FOUND");
  }

  // Validate type-specific required fields
  const newType = input.type ?? existing.type;
  if (newType === "PHONE" && input.phoneNumber === undefined && !existing.type.includes("PHONE")) {
    // Phone number is required for PHONE type
  }
  if (input.phoneNumber !== undefined && newType === "PHONE" && !input.phoneNumber) {
    throw new ServiceError("شماره تلفن برای کانال تلفن الزامی است", "PHONE_REQUIRED");
  }
  if (["WHATSAPP", "TELEGRAM", "INSTAGRAM", "EITAA", "BALE", "RUBIKA"].includes(newType)) {
    const newIdentifier = input.identifier ?? (await prisma.contactChannel.findUnique({ where: { id }, select: { identifier: true } }))?.identifier;
    const newLink = input.link ?? (await prisma.contactChannel.findUnique({ where: { id }, select: { link: true } }))?.link;
    if (!newIdentifier && !newLink) {
      throw new ServiceError("شناسه یا لینک برای این نوع کانال الزامی است", "IDENTIFIER_REQUIRED");
    }
  }

  const beforeData = {
    name: existing.name,
    type: existing.type,
    isActive: existing.isActive,
  };

  const channel = await prisma.contactChannel.update({
    where: { id },
    data: {
      name: input.name,
      type: input.type,
      icon: input.icon,
      color: input.color,
      link: input.link,
      phoneNumber: input.phoneNumber,
      identifier: input.identifier,
      messageTemplate: input.messageTemplate,
      displayLocations: input.displayLocations,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "contacts",
    entityId: id,
    before: beforeData,
    after: { name: channel.name, type: channel.type, isActive: channel.isActive },
    ip,
  });

  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    icon: channel.icon,
    color: channel.color,
    link: channel.link,
    phoneNumber: channel.phoneNumber,
    identifier: channel.identifier,
    messageTemplate: channel.messageTemplate,
    displayLocations: channel.displayLocations,
    sortOrder: channel.sortOrder,
    isActive: channel.isActive,
    createdAt: channel.createdAt.toISOString(),
    updatedAt: channel.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Toggle active status
// ---------------------------------------------------------------------------

export async function toggleContactChannelActive(
  id: string,
  isActive: boolean,
  adminId: string,
  ip?: string
): Promise<ContactChannelDto> {
  const prisma = getPrisma();

  const existing = await prisma.contactChannel.findUnique({
    where: { id },
    select: { id: true, isActive: true, name: true, type: true },
  });
  if (!existing) {
    throw new ServiceError("کانال تماس یافت نشد", "CONTACT_CHANNEL_NOT_FOUND");
  }

  const channel = await prisma.contactChannel.update({
    where: { id },
    data: { isActive },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "contacts",
    entityId: id,
    before: { isActive: existing.isActive, name: existing.name },
    after: { isActive: channel.isActive, name: channel.name },
    ip,
  });

  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    icon: channel.icon,
    color: channel.color,
    link: channel.link,
    phoneNumber: channel.phoneNumber,
    identifier: channel.identifier,
    messageTemplate: channel.messageTemplate,
    displayLocations: channel.displayLocations,
    sortOrder: channel.sortOrder,
    isActive: channel.isActive,
    createdAt: channel.createdAt.toISOString(),
    updatedAt: channel.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Update sort order (bulk)
// ---------------------------------------------------------------------------

export async function updateContactChannelsSortOrder(
  input: z.infer<typeof _updateSortOrderSchema>,
  adminId: string,
  ip?: string
): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(
    input.updates.map((update) =>
      prisma.contactChannel.update({
        where: { id: update.id },
        data: { sortOrder: update.sortOrder },
      })
    )
  );

  await logActivity({
    adminId,
    action: "BULK",
    module: "contacts",
    entityId: "sort-order",
    after: { updates: input.updates },
    ip,
  });
}

// ---------------------------------------------------------------------------
// Delete contact channel
// ---------------------------------------------------------------------------

export async function deleteContactChannel(
  id: string,
  adminId: string,
  ip?: string
): Promise<void> {
  const prisma = getPrisma();

  const existing = await prisma.contactChannel.findUnique({
    where: { id },
    select: { id: true, name: true, type: true },
  });
  if (!existing) {
    throw new ServiceError("کانال تماس یافت نشد", "CONTACT_CHANNEL_NOT_FOUND");
  }

  await prisma.contactChannel.delete({ where: { id } });

  await logActivity({
    adminId,
    action: "DELETE",
    module: "contacts",
    entityId: id,
    before: { name: existing.name, type: existing.type },
    ip,
  });
}