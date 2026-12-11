import 'dotenv/config';
import { DataSource } from 'typeorm';

const databaseurl = process.env.DATABASE_URL;

if (!databaseurl){
    throw new Error('DATABASE_URL is not defined in app/api/.env ');
}

const AppDataqSource = new DataSource({
    type: 'postgres',
    url: databaseurl,

    // autometiclly discover entity files
    entities: ['src/**/*.entity.ts'],

    // migration files created by the TypeORM CLI
    migrations: ['src/database/migrations/*.ts'],

    // database schema must be changed through migrations.
    synchronize: false,

    migrationsTableName: 'migrations',
});

export default AppDataqSource;