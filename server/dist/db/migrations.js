"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMigrations = runMigrations;
const index_1 = require("./index");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const logger_1 = __importDefault(require("../utils/logger"));
async function runMigrations() {
    try {
        logger_1.default.info('Running database migrations...');
        const schemaPath = path_1.default.join(__dirname, 'schema.sql');
        const schema = fs_1.default.readFileSync(schemaPath, 'utf-8');
        await index_1.db.query(schema);
        logger_1.default.info('Database migrations completed successfully');
    }
    catch (error) {
        logger_1.default.error('Failed to run migrations', error);
        throw error;
    }
}
//# sourceMappingURL=migrations.js.map