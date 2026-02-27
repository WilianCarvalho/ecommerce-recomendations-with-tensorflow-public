export class UserController {
    #userService;
    #userView;
    #events;
    constructor({
        userView,
        userService,
        events,
    }) {
        this.#userView = userView;
        this.#userService = userService;
        this.#events = events;
    }

    static init(deps) {
        return new UserController(deps);
    }

    async renderUsers() {
        const users = await this.#userService.getDefaultUsers();

        this.#userView.renderUserOptions(users);
        this.setupCallbacks();
        this.setupPurchaseObserver();

        this.#events.dispatchUsersUpdated({ users });
    }

    setupCallbacks() {
        this.#userView.registerUserSelectCallback(this.handleUserSelect.bind(this));
        this.#userView.registerPurchaseRemoveCallback(this.handlePurchaseRemove.bind(this));
    }

    setupPurchaseObserver() {
        this.#events.onPurchaseAdded(
            async (...data) => {
                return this.handlePurchaseAdded(...data);
            }
        );
    }

    async handleUserSelect(userId) {
        const user = await this.#userService.getUserById(userId);
        this.#events.dispatchUserSelected(user);
        return this.displayUserDetails(user);
    }

    async handlePurchaseAdded({ user, product }) {
        const updatedUser = await this.#userService.addPurchase(user.id, product.id);
        if (!updatedUser) return;

        const lastPurchase = updatedUser.purchases[updatedUser.purchases.length - 1];
        if (lastPurchase) {
            this.#userView.addPastPurchase(lastPurchase);
        }

        const users = await this.#userService.getUsers();
        this.#events.dispatchUsersUpdated({ users });
    }

    async handlePurchaseRemove({ userId, product }) {
        const updatedUser = await this.#userService.removePurchase(userId, product.id);
        if (!updatedUser) return;

        const updatedUsers = await this.#userService.getUsers();
        this.#events.dispatchUsersUpdated({ users: updatedUsers });
    }

    async displayUserDetails(user) {
        this.#userView.renderUserDetails(user);
        this.#userView.renderPastPurchases(user.purchases);
    }

    getSelectedUserId() {
        return this.#userView.getSelectedUserId();
    }
}
