-- AlterTable
ALTER TABLE "InventoryAction" ADD COLUMN     "mealCookId" TEXT;

-- AlterTable
ALTER TABLE "InventoryStateAction" ADD COLUMN     "mealCookId" TEXT;

-- AlterTable
ALTER TABLE "MealDish" ADD COLUMN     "cookId" TEXT;

-- CreateTable
CREATE TABLE "MealCook" (
    "id" TEXT NOT NULL,
    "mealId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "MealCook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MealCook_mealId_idx" ON "MealCook"("mealId");

-- CreateIndex
CREATE INDEX "InventoryAction_mealCookId_idx" ON "InventoryAction"("mealCookId");

-- CreateIndex
CREATE INDEX "InventoryStateAction_mealCookId_idx" ON "InventoryStateAction"("mealCookId");

-- CreateIndex
CREATE INDEX "MealDish_cookId_idx" ON "MealDish"("cookId");

-- AddForeignKey
ALTER TABLE "MealDish" ADD CONSTRAINT "MealDish_cookId_fkey" FOREIGN KEY ("cookId") REFERENCES "MealCook"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryStateAction" ADD CONSTRAINT "InventoryStateAction_mealCookId_fkey" FOREIGN KEY ("mealCookId") REFERENCES "MealCook"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryAction" ADD CONSTRAINT "InventoryAction_mealCookId_fkey" FOREIGN KEY ("mealCookId") REFERENCES "MealCook"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealCook" ADD CONSTRAINT "MealCook_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealCook" ADD CONSTRAINT "MealCook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
