console.error(
  'Refusing unguarded db:migrate.\n'
  + 'Use one of:\n'
  + '  pnpm db:migrate:dev   # DATABASE_URL → barbershop_dev only\n'
  + '  pnpm db:migrate:test  # BARBERSHOP_TEST_DATABASE_URL → barbershop_test only',
)
process.exit(1)
