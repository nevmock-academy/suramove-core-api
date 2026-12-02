export function parseQuery(req, schema) {
    const { error, value } = schema.validate(req.query, {
        abortEarly: false,
        convert: true,
    });

    if (error) {
        error.source = "query";
        throw error;
    }

    return value;
}