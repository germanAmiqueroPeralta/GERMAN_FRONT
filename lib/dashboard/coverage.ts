/** Porcentaje redondeado de cumplidas sobre exigibles (0 si no hay exigibles). Lo usan el panel y las estadísticas. */
export const pct = (done: number, due: number) => (due ? Math.round((done / due) * 100) : 0);
