const SAFE_ERROR_CODE = /^(?:[0-9A-Z]{5}|SQLITE_[A-Z0-9_]{1,24})$/;
const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;
const SAFE_LABEL = /^[a-z][a-z0-9_]{0,63}$/;

function safeField(value, pattern) {
  return typeof value === 'string' && pattern.test(value) ? value : undefined;
}

/** Return only bounded, structured diagnostic fields; never include message/stack/parameters. */
export function safeErrorDiagnostics(error, operation) {
  const fields = {
    operation: safeField(operation, SAFE_LABEL) || 'unknown_operation',
    errorType: safeField(error?.name, SAFE_IDENTIFIER) || 'Error',
    code: safeField(error?.code, SAFE_ERROR_CODE),
    severity: safeField(error?.severity, /^[A-Z]{1,16}$/),
    schema: safeField(error?.schema, SAFE_IDENTIFIER),
    table: safeField(error?.table, SAFE_IDENTIFIER),
    column: safeField(error?.column, SAFE_IDENTIFIER),
    constraint: safeField(error?.constraint, SAFE_IDENTIFIER),
  };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

export function logSafeError(logger, event, error, operation) {
  const label = safeField(event, SAFE_LABEL) || 'operation_failed';
  logger.error(`[server-diagnostic] ${label}`, safeErrorDiagnostics(error, operation));
}
