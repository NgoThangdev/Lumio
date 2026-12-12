import { optionalDate, parseInitialStockDates } from './add-item-input.js';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Param,
  Query,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard.js';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { InventoryService } from './inventory.service.js';
import { InventoryStateService } from './inventory-state.service.js';
import { InventoryReadService } from './inventory-read.service.js';
import { InventoryUndoService } from './inventory-undo.service.js';
import { InventoryItemLifecycleService } from './inventory-item-lifecycle.service.js';
import { ItemTemplatesService } from './item-templates.service.js';

@Controller('api/households/:householdId/item-templates')
@UseGuards(SessionGuard)
export class ItemTemplatesController {
  constructor(private readonly templates: ItemTemplatesService) {}

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Query('locale') locale: unknown,
  ) {
    return this.templates.list(request.actorId, householdId, locale);
  }
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(`${label} is required.`);
  }
  return value;
}

@Controller('api/households/:householdId/items')
@UseGuards(SessionGuard)
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly state: InventoryStateService,
    private readonly readService: InventoryReadService,
    private readonly undoService: InventoryUndoService,
    private readonly lifecycle: InventoryItemLifecycleService,
  ) {}

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length > 0) {
      return this.readService.inventory(request.actorId, householdId, query);
    }
    return this.inventory.listItems(request.actorId, householdId);
  }

  @Get('archived')
  archived(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
  ) {
    return this.lifecycle.archived(request.actorId, householdId);
  }

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Body()
    body: Record<string, unknown>,
  ) {
    const initialStock = parseInitialStockDates(body?.initialStock);

    return this.inventory.createItem({
      actorId: request.actorId,
      householdId,
      name: requiredString(body?.name, 'Item name'),
      illustrationKey: body?.illustrationKey,
      primaryUnit: requiredString(body?.primaryUnit, 'Primary unit'),
      trackingMode: body?.trackingMode as
        'QUANTITY' | 'FIVE_LEVEL' | 'PRESENCE_BACKUP' | undefined,
      categoryId: body?.categoryId,
      locationId: body?.locationId,
      tagIds: body?.tagIds,
      initialStock,
      lowStockThreshold: body?.lowStockThreshold,
      buyThreshold: body?.buyThreshold,
      targetStock: body?.targetStock,
      safetyBuffer: body?.safetyBuffer,
      expiryReminderDays: body?.expiryReminderDays,
    });
  }

  @Post('bulk')
  bulkCreate(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Body() body: unknown,
  ) {
    return this.inventory.bulkCreateItems(request.actorId, householdId, body);
  }

  @Get(':itemId')
  read(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.inventory.readItem({
      actorId: request.actorId,
      householdId,
      itemId,
    });
  }

  @Patch(':itemId')
  edit(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.lifecycle.edit(
      request.actorId,
      householdId,
      itemId,
      body ?? {},
    );
  }

  @Put(':itemId/tracking-mode')
  changeTrackingMode(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.lifecycle.changeTrackingMode(
      request.actorId,
      householdId,
      itemId,
      body,
    );
  }

  @Post(':itemId/archive')
  archive(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.lifecycle.archive(request.actorId, householdId, itemId);
  }

  @Post(':itemId/restore')
  restore(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.lifecycle.restore(request.actorId, householdId, itemId);
  }

  @Delete(':itemId')
  @HttpCode(204)
  permanentlyDelete(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.lifecycle.permanentlyDelete(
      request.actorId,
      householdId,
      itemId,
      body,
    );
  }

  @Put(':itemId/config')
  configure(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.inventory.configureItem({
      actorId: request.actorId,
      householdId,
      itemId,
      minimumStock: body?.minimumStock,
      lowStockThreshold: body?.lowStockThreshold,
      buyThreshold: body?.buyThreshold,
      targetStock: body?.targetStock,
      neverRunOut: body?.neverRunOut,
      predictionEnabled: body?.predictionEnabled,
      safetyBuffer: body?.safetyBuffer,
      expiryReminderDays: body?.expiryReminderDays,
    });
  }

  @Post(':itemId/restock')
  restock(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body()
    body: {
      quantity?: unknown;
      expiryDate?: unknown;
      purchaseDate?: unknown;
      freezeDate?: unknown;
      locationId?: unknown;
    },
  ) {
    return this.inventory.restockQuantity({
      actorId: request.actorId,
      householdId,
      itemId,
      quantity: requiredString(body?.quantity, 'Quantity'),
      expiryDate: optionalDate(body?.expiryDate, 'Expiry date'),
      purchaseDate: optionalDate(body?.purchaseDate, 'Purchase date'),
      freezeDate: optionalDate(body?.freezeDate, 'Freeze date'),
      locationId: body?.locationId,
    });
  }

  @Post(':itemId/use')
  use(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: { quantity?: unknown },
  ) {
    return this.inventory.useQuantity({
      actorId: request.actorId,
      householdId,
      itemId,
      quantity: requiredString(body?.quantity, 'Quantity'),
    });
  }

  @Post(':itemId/undo')
  undo(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: { actionKind?: unknown; actionId?: unknown },
  ) {
    return this.undoService.undo(
      request.actorId,
      householdId,
      itemId,
      body ?? {},
    );
  }

  @Put(':itemId/opening-config')
  configureOpening(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body()
    body: {
      enabled?: unknown;
      recommendedDaysAfterOpening?: unknown;
      packageCountConfirmed?: unknown;
    },
  ) {
    return this.inventory.configureOpening(
      request.actorId,
      householdId,
      itemId,
      body?.enabled,
      body?.recommendedDaysAfterOpening,
      body?.packageCountConfirmed,
    );
  }

  @Post(':itemId/open')
  openQuantity(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.inventory.openQuantity(request.actorId, householdId, itemId);
  }

  @Post(':itemId/finish-opened')
  finishOpened(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.inventory.finishOpened(request.actorId, householdId, itemId);
  }

  @Put(':itemId/state/config')
  configureState(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.state.configure(
      request.actorId,
      householdId,
      itemId,
      body?.lowAtLevel,
      body?.buyAtLevel,
      body?.neverRunOut,
    );
  }

  @Post(':itemId/state/level')
  updateLevel(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: { level?: unknown },
  ) {
    return this.state.transition(request.actorId, householdId, itemId, {
      type: 'UPDATE_LEVEL',
      level: body?.level,
    });
  }

  @Post(':itemId/state/backups')
  addBackups(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: { count?: unknown },
  ) {
    return this.state.transition(request.actorId, householdId, itemId, {
      type: 'ADD_BACKUP',
      count: body?.count,
    });
  }

  @Post(':itemId/state/open-refill')
  openRefill(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.state.transition(request.actorId, householdId, itemId, {
      type: 'OPEN_REFILL',
    });
  }

  @Post(':itemId/state/presence')
  setPresence(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('itemId') itemId: string,
    @Body() body: { present?: unknown },
  ) {
    return this.state.transition(request.actorId, householdId, itemId, {
      type: 'SET_PRESENCE',
      present: body?.present,
    });
  }
}
