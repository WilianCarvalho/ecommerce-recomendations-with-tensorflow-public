export class ProductService {
    #apiBaseUrl;

    constructor(apiBaseUrl = 'http://localhost:4000') {
        this.#apiBaseUrl = apiBaseUrl;
    }

    async getProducts() {
        const response = await fetch(`${this.#apiBaseUrl}/api/products`);
        if (!response.ok) {
            throw new Error('Falha ao carregar produtos do banco via API.');
        }

        const data = await response.json();
        if (!Array.isArray(data.products)) {
            throw new Error('Resposta invalida de /api/products.');
        }

        return data.products;
    }

    async getProductById(id) {
        const products = await this.getProducts();
        return products.find(product => product.id === id);
    }

    async getProductsByIds(ids) {
        const products = await this.getProducts();
        return products.filter(product => ids.includes(product.id));
    }
}
