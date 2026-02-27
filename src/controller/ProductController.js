export class ProductController {
    #productView;
    #currentUser = null;
    #events;
    #productService;
    #vectorRecommendationService;
    constructor({
        productView,
        events,
        productService,
        vectorRecommendationService = null,
    }) {
        this.#productView = productView;
        this.#productService = productService;
        this.#vectorRecommendationService = vectorRecommendationService;
        this.#events = events;
        this.init();
    }

    static init(deps) {
        return new ProductController(deps);
    }

    async init() {
        this.setupCallbacks();
        this.setupEventListeners();
        try {
            const products = await this.#productService.getProducts();
            this.#productView.render(products, true);
        } catch (error) {
            console.error('Nao foi possivel carregar produtos do banco.', error.message);
            this.#productView.render([], true);
        }
    }

    setupEventListeners() {

        this.#events.onUserSelected(async (user) => {
            this.#currentUser = user;
            this.#productView.onUserSelected(user);
            await this.tryVectorRecommendations(user);
        });

        this.#events.onRecommendationsReady(({ recommendations }) => {
            this.#productView.render(recommendations, false);
        });
    }

    setupCallbacks() {
        this.#productView.registerBuyProductCallback(this.handleBuyProduct.bind(this));
    }

    async handleBuyProduct(product) {
        const user = this.#currentUser;
        this.#events.dispatchPurchaseAdded({ user, product });
    }

    async tryVectorRecommendations(user) {
        if (!this.#vectorRecommendationService) return false;

        try {
            const recommendations = await this.#vectorRecommendationService.getRecommendations(user);
            if (recommendations.length) {
                this.#productView.render(recommendations, false);
                return true;
            }

            return false;
        } catch (error) {
            console.warn('Vector API indisponivel, sem fallback automatico para recomendacao local.', error.message);
            return false;
        }
    }

}
