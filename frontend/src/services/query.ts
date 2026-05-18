type QueryValue = string | number | boolean | null | undefined;

export const toQueryString = (query: Record<string, QueryValue> = {}) => {
  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    params.set(key, String(value));
  });

  return params.toString();
};
