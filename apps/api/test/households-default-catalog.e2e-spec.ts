import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DEFAULT_CATALOG } from '../src/households/default-catalog.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Household starter catalog (database)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const users: string[] = [];
  const households: string[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const where = { householdId: { in: households } };
    await prisma.category.deleteMany({ where });
    await prisma.location.deleteMany({ where });
    await prisma.membership.deleteMany({ where });
    await prisma.household.deleteMany({ where: { id: { in: households } } });
    await prisma.userSession.deleteMany({ where: { userId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
  });

  it.each(['vi', 'en', undefined] as const)(
    'returns exactly 12 categories and 9 locations for locale %s',
    async (locale) => {
      const account = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: `${randomUUID()}@example.invalid`,
          password: 'fixture-password-123',
        })
        .expect(201);
      users.push(account.body.id as string);
      const cookie = (account.headers['set-cookie'] as string[])[0].split(
        ';',
      )[0];
      const created = await request(app.getHttpServer())
        .post('/api/households')
        .set('Cookie', cookie)
        .send({
          name: 'Starter catalog fixture',
          ...(locale === undefined ? {} : { locale }),
        })
        .expect(201);
      const householdId = created.body.id as string;
      households.push(householdId);
      const language = locale ?? 'en';
      const categories = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/categories`)
        .set('Cookie', cookie)
        .expect(200);
      expect(categories.body).toHaveLength(12);
      expect(categories.body).toEqual(
        expect.arrayContaining(
          DEFAULT_CATALOG.categories.map((category) =>
            expect.objectContaining({
              name: category.names[language],
              shoppingSection: category.shoppingSection,
              defaultTrackingMode: null,
              defaultPrimaryUnit: null,
              defaultLowStockThreshold: null,
              defaultBuyThreshold: null,
              defaultTargetStock: null,
              defaultSafetyBuffer: null,
              defaultExpiryReminderDays: null,
            }),
          ),
        ),
      );
      const locations = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/locations`)
        .set('Cookie', cookie)
        .expect(200);
      expect(locations.body).toHaveLength(9);
      expect(locations.body).toEqual(
        expect.arrayContaining(
          DEFAULT_CATALOG.locations.map((location) =>
            expect.objectContaining({ name: location.names[language] }),
          ),
        ),
      );
      expect(
        await prisma.membership.findUniqueOrThrow({
          where: {
            userId_householdId: {
              userId: account.body.id as string,
              householdId,
            },
          },
        }),
      ).toMatchObject({ role: 'ADMIN' });
    },
  );
});
