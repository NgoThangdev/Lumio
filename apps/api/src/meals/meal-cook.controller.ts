import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  SessionGuard,
  type AuthenticatedRequest,
} from '../auth/session.guard.js';
import { MealCookService } from './meal-cook.service.js';

@Controller('api/households/:householdId/meals')
@UseGuards(SessionGuard)
export class MealCookController {
  constructor(private readonly cooks: MealCookService) {}

  @Post(':mealId/cooks/:cookId/undo')
  @HttpCode(200)
  undo(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
    @Param('cookId') cookId: string,
  ) {
    return this.cooks.undo(request.actorId, householdId, mealId, cookId);
  }

  @Get(':mealId/cook-preview')
  preview(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
    @Query('dishIds') dishIds: unknown,
  ) {
    return this.cooks.preview(request.actorId, householdId, mealId, dishIds);
  }

  @Post(':mealId/cook')
  @HttpCode(200)
  cook(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('mealId') mealId: string,
    @Body() body: unknown,
  ) {
    return this.cooks.cook(request.actorId, householdId, mealId, body);
  }
}
