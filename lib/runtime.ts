import { browser } from 'wxt/browser';
import { browserLang } from './languages';
import { createClient } from './messages';
import { createStore, type StorageArea } from './storage';

export const store = createStore(browser.storage.local as unknown as StorageArea, { fallbackLang: browserLang });
export const client = createClient((req) => browser.runtime.sendMessage(req));
