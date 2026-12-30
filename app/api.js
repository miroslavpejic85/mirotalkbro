'use strict';

const { v4: uuidV4 } = require('uuid');

// Published in the templates, never accepted
const DEFAULT_API_KEY_SECRET = 'mirotalkbro_default_secret';

module.exports = class ServerApi {
    constructor(host = null, authorization = null, apiKeySecret = null) {
        this._host = host;
        this._authorization = authorization;
        this._api_key_secret = apiKeySecret;
        this._protocol = this.getProtocol();
    }

    // False while API_KEY_SECRET is unset or still the published default: the REST API stays closed
    static isOwnSecret(secret) {
        return typeof secret === 'string' && secret !== '' && secret !== DEFAULT_API_KEY_SECRET;
    }

    isAuthorized() {
        return ServerApi.isOwnSecret(this._api_key_secret) && this._authorization === this._api_key_secret;
    }

    getUnauthorizedError() {
        return ServerApi.isOwnSecret(this._api_key_secret)
            ? 'Unauthorized!'
            : 'Set your own API_KEY_SECRET to use the REST API.';
    }

    getJoinURL(data) {
        const url = this._protocol + this._host;
        const { room } = data;
        return {
            broadcast: url + '/broadcast?id=' + room + '&name=' + this.getRandomStr(99999),
            viewer: url + '/viewer?id=' + room + '&name=' + 'viewer-' + this.getRandomStr(99999),
            viewerHome: url + '/home?id=' + room,
        };
    }

    getProtocol() {
        return 'http' + (this._host.includes('localhost') ? '' : 's') + '://';
    }

    getRandomStr(max) {
        return Math.floor(Math.random() * max).toString();
    }
};
