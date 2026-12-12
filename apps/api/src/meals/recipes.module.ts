import { InventoryModule } from '../inventory/inventory.module.js';
import { MealCookService } from './meal-cook.service.js';
import { MealCookController } from './meal-cook.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RecipesController } from './recipes.controller.js';
import { RecipesService } from './recipes.service.js';

import { MealPlansController } from './meal-plans.controller.js';
import { MealPlansService } from './meal-plans.service.js';

@Module({
  imports: [AuthModule, PrismaModule, InventoryModule],
  controllers: [RecipesController, MealPlansController, MealCookController],
  providers: [RecipesService, MealPlansService, MealCookService],
})
export class RecipesModule {}
