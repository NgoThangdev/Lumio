-- CreateEnum
CREATE TYPE "MealStatus" AS ENUM ('PLANNED', 'COOKED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "ShoppingEntrySource" ADD VALUE 'RECIPE';

-- AlterTable
ALTER TABLE "ShoppingEntry" ADD COLUMN     "mealId" TEXT;

-- CreateTable
CREATE TABLE "Meal" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "plannedDate" DATE NOT NULL,
    "status" "MealStatus" NOT NULL DEFAULT 'PLANNED',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealDish" (
    "id" TEXT NOT NULL,
    "mealId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "servings" INTEGER NOT NULL,
    "cookedAt" TIMESTAMP(3),
    "cookedByUserId" TEXT,

    CONSTRAINT "MealDish_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Meal_householdId_status_plannedDate_idx" ON "Meal"("householdId", "status", "plannedDate");

-- CreateIndex
CREATE INDEX "MealDish_recipeId_idx" ON "MealDish"("recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "MealDish_mealId_recipeId_key" ON "MealDish"("mealId", "recipeId");

-- CreateIndex
CREATE INDEX "ShoppingEntry_mealId_idx" ON "ShoppingEntry"("mealId");

-- AddForeignKey
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealDish" ADD CONSTRAINT "MealDish_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealDish" ADD CONSTRAINT "MealDish_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealDish" ADD CONSTRAINT "MealDish_cookedByUserId_fkey" FOREIGN KEY ("cookedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingEntry" ADD CONSTRAINT "ShoppingEntry_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
