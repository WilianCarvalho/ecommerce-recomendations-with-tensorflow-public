const average = (numbers) => numbers.reduce((acc, current) => acc + current, 0) / numbers.length;

export function buildVectorSchema(products) {
    const categories = [...new Set(products.map((product) => product.category))].sort();
    const colors = [...new Set(products.map((product) => product.color))].sort();
    const prices = products.map((product) => product.price);

    return {
        categories,
        colors,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
    };
}

function normalize(value, min, max) {
    if (max === min) return 0;
    return (value - min) / (max - min);
}

function oneHot(value, values) {
    return values.map((item) => (item === value ? 1 : 0));
}

export function encodeProduct(product, schema) {
    const priceVector = [normalize(product.price, schema.minPrice, schema.maxPrice)];
    const categoryVector = oneHot(product.category, schema.categories);
    const colorVector = oneHot(product.color, schema.colors);

    return [...priceVector, ...categoryVector, ...colorVector];
}

export function encodeUserFromPurchases(purchases, schema) {
    if (!purchases.length) {
        const size = 1 + schema.categories.length + schema.colors.length;
        return new Array(size).fill(0);
    }

    const encodedPurchases = purchases.map((purchase) => encodeProduct(purchase, schema));
    const vectorSize = encodedPurchases[0].length;

    const centroid = Array.from({ length: vectorSize }, (_, index) => {
        const values = encodedPurchases.map((encodedPurchase) => encodedPurchase[index]);
        return average(values);
    });

    return centroid;
}

export function toVectorLiteral(vector) {
    return `[${vector.join(',')}]`;
}
