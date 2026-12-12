import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { keys } from '@/shared/api/keys';
import { formatDateOnly, formatNumber, tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { mealsApi } from './mealsApi';
import { MealEditorSheet } from './MealEditorSheet';

export function UpcomingMeals({
  householdId,
  hasRecipes,
}: {
  householdId: string;
  hasRecipes: boolean | undefined;
}) {
  const [planning, setPlanning] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const meals = useQuery({
    queryKey: keys.meals(householdId),
    queryFn: ({ signal }) => mealsApi.list(householdId, signal),
  });
  return (
    <>
      <Card className="meals-list">
        <div className="meals-list-header">
          <h2>{tr('meals:upcomingMeals')}</h2>
          {hasRecipes && (
            <Button onClick={() => setPlanning(true)}>
              {tr('meals:planMeal')}
            </Button>
          )}
        </div>
        {hasRecipes === false && <p>{tr('meals:recipeFirstHint')}</p>}
        {uncertain && (
          <Notice kind="error">{tr('meals:mealCreateUnknown')}</Notice>
        )}
        {meals.isPending ? (
          <p role="status">{tr('meals:loading')}</p>
        ) : meals.isError ? (
          <>
            <Notice kind="error">{tr('meals:mealsLoadError')}</Notice>
            <Button
              disabled={meals.isFetching}
              onClick={() => void meals.refetch()}
            >
              {tr('meals:retry')}
            </Button>
          </>
        ) : !meals.data.length ? (
          <p>{tr('meals:noUpcomingMeals')}</p>
        ) : (
          <ul className="meals-recipes">
            {meals.data.map((meal) => (
              <li key={meal.id}>
                <Link
                  className="meals-recipe-row"
                  to={`/households/${householdId}/meals/${meal.id}`}
                >
                  <strong>{formatDateOnly(meal.plannedDate)}</strong>
                  {meal.overdue && <span>{tr('meals:pastDate')}</span>}
                  <span>{meal.dishes.map((dish) => dish.name).join(', ')}</span>
                  {meal.dishes.some((dish) => !!dish.cookedAt) &&
                    meal.dishes.some((dish) => !dish.cookedAt) && (
                      <span>
                        {tr('meals:cookProgress', {
                          cooked: formatNumber(
                            meal.dishes.filter((dish) => !!dish.cookedAt)
                              .length,
                          ),
                          total: formatNumber(meal.dishes.length),
                        })}
                      </span>
                    )}
                  <span>
                    {meal.shortageCount > 0
                      ? tr('meals:ingredientsShort', {
                          value: formatNumber(meal.shortageCount),
                        })
                      : tr('meals:enoughIngredients')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {planning && (
        <MealEditorSheet
          householdId={householdId}
          onClose={() => setPlanning(false)}
          onUnknownCreate={() => setUncertain(true)}
        />
      )}
    </>
  );
}
