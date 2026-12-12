import {
  Body,
  Controller,
  Delete,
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
import { RecipesService } from './recipes.service.js';

@Controller('api/households/:householdId/recipes')
@UseGuards(SessionGuard)
export class RecipesController {
  constructor(private readonly recipes: RecipesService) {}

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
  ) {
    return this.recipes.list(request.actorId, householdId);
  }

  @Get(':recipeId')
  detail(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('recipeId') recipeId: string,
  ) {
    return this.recipes.detail(request.actorId, householdId, recipeId);
  }

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Body() body: unknown,
  ) {
    return this.recipes.create(request.actorId, householdId, body);
  }

  @Put(':recipeId')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('recipeId') recipeId: string,
    @Body() body: unknown,
  ) {
    return this.recipes.update(request.actorId, householdId, recipeId, body);
  }

  @Delete(':recipeId')
  @HttpCode(204)
  archive(
    @Req() request: AuthenticatedRequest,
    @Param('householdId') householdId: string,
    @Param('recipeId') recipeId: string,
  ) {
    return this.recipes.archive(request.actorId, householdId, recipeId);
  }
}
