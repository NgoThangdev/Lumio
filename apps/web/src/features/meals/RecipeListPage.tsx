import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { keys } from '@/shared/api/keys';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { formatNumber, tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { recipesApi } from './recipesApi';
import { UpcomingMeals } from './UpcomingMeals';
import './meals.css';

export function RecipeListPage() {
  const householdId = useHousehold().id;
  const base = `/households/${householdId}/meals/recipes`;
  const recipes = useQuery({
    queryKey: keys.recipes(householdId),
    queryFn: ({ signal }) => recipesApi.list(householdId, signal),
  });

  return (
    <>
      <UpcomingMeals
        householdId={householdId}
        hasRecipes={recipes.data ? recipes.data.length > 0 : undefined}
      />
      <Card className="meals-list">
        <div className="meals-list-header">
          <h2>{tr('meals:recipes')}</h2>
          <Link className="primary" to={`${base}/new`}>
            {tr('meals:addRecipe')}
          </Link>
        </div>
        {recipes.isPending ? (
          <p className="muted" role="status">
            {tr('meals:loading')}
          </p>
        ) : recipes.isError ? (
          <>
            <Notice kind="error">{tr('meals:loadError')}</Notice>
            <Button
              variant="secondary"
              disabled={recipes.isFetching}
              onClick={() => void recipes.refetch()}
            >
              {tr('meals:retry')}
            </Button>
          </>
        ) : recipes.data.length === 0 ? (
          <div className="meals-empty">
            <h3>{tr('meals:emptyTitle')}</h3>
            <p className="muted">{tr('meals:emptyHint')}</p>
            <Link className="primary" to={`${base}/new`}>
              {tr('meals:createFirst')}
            </Link>
          </div>
        ) : (
          <ul className="meals-recipes">
            {recipes.data.map((recipe) => (
              <li key={recipe.id}>
                <Link className="meals-recipe-row" to={`${base}/${recipe.id}`}>
                  <strong>{recipe.name}</strong>
                  <span className="muted">
                    {tr('meals:servings', {
                      value: formatNumber(recipe.servings),
                    })}
                    {' · '}
                    {tr('meals:ingredients', {
                      value: formatNumber(recipe.ingredientCount),
                    })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
