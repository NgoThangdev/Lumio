import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard.js';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { MealPlansService } from './meal-plans.service.js';

@Controller('api/households/:householdId/meals')
@UseGuards(SessionGuard)
export class MealPlansController {
  constructor(private readonly meals: MealPlansService) {}

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
  ) {
    return this.meals.list(request.actorId, householdId);
  }

  @Get(':mealId')
  detail(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
  ) {
    return this.meals.detail(request.actorId, householdId, mealId);
  }

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Body() body: unknown,
  ) {
    return this.meals.create(request.actorId, householdId, body);
  }

  @Put(':mealId')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
    @Body() body: unknown,
  ) {
    return this.meals.update(request.actorId, householdId, mealId, body);
  }

  @Post(':mealId/cancel')
  @HttpCode(200)
  cancel(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
  ) {
    return this.meals.cancel(request.actorId, householdId, mealId);
  }

  @Post(':mealId/shortages-to-trip')
  @HttpCode(200)
  shortages(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
    @Body() body: unknown,
  ) {
    return this.meals.shortages(request.actorId, householdId, mealId, body);
  }
}
