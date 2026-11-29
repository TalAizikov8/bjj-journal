process.env.APP_ENV = "test";
process.env.SEED_DEMO = "false";
process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
process.env.MEDIA_STORAGE_PROVIDER = "local";
delete process.env.JOURNAL_STORE;
delete process.env.BLOB_READ_WRITE_TOKEN;
process.env.APP_TIMEZONE = "America/Toronto";
