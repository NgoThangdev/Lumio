import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { AuthPage } from '@/features/auth/AuthPage';
import { authReturnPath } from '@/features/auth/returnPath';
import { CatalogManagePage } from '@/features/households/catalog/CatalogManagePage';
import { HouseholdManagePage } from '@/features/households/HouseholdManagePage';
import { InvitationPage } from '@/features/households/InvitationPage';
import { HomePage } from '@/features/home/HomePage';
import { RecipeListPage } from '@/features/meals/RecipeListPage';
import { MealDetailPage } from '@/features/meals/MealDetailPage';
import { RecipeEditorPage } from '@/features/meals/RecipeEditorPage';
import { QuickStartScreen } from '@/features/inventory/quick-start/QuickStartScreen';
import { InventoryPage } from '@/features/inventory/list/InventoryPage';
import { ItemDetailPage } from '@/features/inventory/item-detail/ItemDetailPage';
import { LocationStockCheckPage } from '@/features/inventory/location-check/LocationStockCheckPage';
import { QuickPurchasePage } from '@/features/shopping/QuickPurchasePage';
import { ShoppingPage } from '@/features/shopping/ShoppingPage';
import { ArchivedTripsPage } from '@/features/shopping/ArchivedTripsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { AttentionPage } from '@/features/attention/AttentionPage';
import { api } from '@/shared/api/client';
import type { User } from '@/shared/api/types';
import { SignedInShell } from './SignedInShell';
import { RequireSignIn } from './RequireSignIn';
import { HouseholdBoundary } from './household/HouseholdBoundary';
import { HouseholdsRoute } from './HouseholdsRoute';
import { LastHouseholdRedirect } from './household/LastHouseholdRedirect';

export function AppRoutes({
  user,
  onSessionChange,
}: {
  user: User | null;
  onSessionChange: (user: User | null) => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: unknown } | null)?.from;
  const returnPath = authReturnPath(from);

  return (
    <Routes>
      <Route
        path="/sign-in"
        element={
          user ? (
            returnPath !== '/households' || from === '/households' ? (
              <Navigate to={returnPath} replace />
            ) : (
              <LastHouseholdRedirect user={user} />
            )
          ) : (
            <AuthPage onAuthed={onSessionChange} />
          )
        }
      />
      <Route path="/invite/:secret" element={<InvitationPage user={user} />} />
      <Route element={user ? <SignedInShell user={user} /> : <RequireSignIn />}>
        <Route path="/attention" element={<AttentionPage user={user!} />} />
        <Route
          path="/settings"
          element={
            <SettingsPage
              user={user!}
              onSignOut={async () => {
                await api('/auth/sign-out', 'POST');
                onSessionChange(null);
                void navigate('/sign-in', { replace: true });
              }}
            />
          }
        />
        <Route path="/households" element={<HouseholdsRoute user={user!} />} />
        <Route path="/households/:householdId" element={<HouseholdBoundary />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="manage/catalog" element={<CatalogManagePage />} />
          <Route path="manage" element={<HouseholdManagePage user={user!} />} />
          <Route path="members" element={<Navigate to="../manage" replace />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="meals" element={<RecipeListPage />} />
          <Route path="meals/:mealId" element={<MealDetailPage />} />
          <Route path="meals/recipes/new" element={<RecipeEditorPage />} />
          <Route
            path="meals/recipes/:recipeId"
            element={<RecipeEditorPage />}
          />
          <Route path="inventory/quick-start" element={<QuickStartScreen />} />
          <Route path="inventory/:itemId" element={<ItemDetailPage />} />
          <Route
            path="locations/:locationId/check"
            element={<LocationStockCheckPage />}
          />
          <Route path="shopping" element={<ShoppingPage />} />
          <Route path="shopping/archived" element={<ArchivedTripsPage />} />
          <Route
            path="shopping/quick-purchase"
            element={<QuickPurchasePage />}
          />
          <Route path="shopping/:tripId" element={<ShoppingPage />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          user ? (
            <LastHouseholdRedirect user={user} />
          ) : (
            <Navigate to="/sign-in" replace />
          )
        }
      />
    </Routes>
  );
}
