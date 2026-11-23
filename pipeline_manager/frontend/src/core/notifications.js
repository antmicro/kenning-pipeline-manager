/*
 * Copyright (c) 2022-2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Handles incoming notifications from Pipeline Manager: creates toast
 * notifications (popup), adds them to store for notifications panel,
 * logs appropriate notification to terminal window
 */

import { notificationStore, terminalStore } from './stores.js';
import CombinedError from './errors.js';

export const LOG_LEVEL = {
    info: 0,
    warning: 1,
    error: 2,
};

let toast;

export default class NotificationHandler {
    static NotificationHandler = true;

    static defaultShowOption = true;

    /** @type{ keyof LOG_LEVEL | undefined } */
    static logLevel = undefined;

    static showNotifications = true;

    /**
     * Sets the showNotification flag. If set to false, no popup
     * notifications are shown
     *
     * @param show new value for showNotification
     */
    static setShowNotification(show) {
        NotificationHandler.showNotifications = show;
    }

    /**
     * Sets the default showNotification flag value.
     * Does not change whether the notifications are actually set or not,
     * this should be done in `setShowNotification` or `restoreShowNotification`
     * methods
     *
     * @param showOption default value for showNotification flag
     */
    static setShowOption(showOption) {
        NotificationHandler.defaultShowOption = showOption;
    }

    /**
     * Restores show notification flag to it's default value
     */
    static restoreShowNotification() {
        NotificationHandler.showNotifications = NotificationHandler.defaultShowOption;
    }

    static #currentTimestamp() {
        const date = new Date();
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        const seconds = date.getSeconds().toString().padStart(2, '0');
        return `${hours}:${minutes}:${seconds}`;
    }

    // These two modules are imported this way because when importing them statically
    // the validate script does not work because it does not understand vue files
    static vueToastification = undefined;

    static async importToastification() {
        if (NotificationHandler.vueToastification === undefined) {
            const v = await import(/* webpackMode: "eager" */ 'vue-toastification');
            NotificationHandler.vueToastification = v;
        }
    }

    static notification = undefined;

    static async importNotification() {
        if (NotificationHandler.notification === undefined) {
            const n = await import(/* webpackMode: "eager" */ '../components/Notification.vue');
            NotificationHandler.notification = n;
        }
    }

    static showToast(type, message, timestamp = null, showPopUp = false) {
        const timestampCurrent = timestamp ?? NotificationHandler.#currentTimestamp();
        NotificationHandler.importToastification().then(() => {
            if (toast === undefined) {
                toast = NotificationHandler.vueToastification.createToastInterface({
                    timeout: 5000,
                    position: NotificationHandler.vueToastification.POSITION.BOTTOM_RIGHT,
                    icon: false,
                    closeButton: false,
                });
            }

            NotificationHandler.importNotification().then(() => {
                const content = {
                    component: NotificationHandler.notification.default,
                    props: {
                        type,
                        message,
                        timestamp: timestampCurrent,
                    },
                };

                if (
                    (LOG_LEVEL[type] >= LOG_LEVEL[
                        NotificationHandler.logLevel?.toLowerCase() ?? 'warning'
                    ] && NotificationHandler.showNotifications) || showPopUp
                ) {
                    toast(content);
                } else {
                    const bell = document.querySelector('#navbar-bell>.indicator');
                    if (bell) {
                        bell.classList.remove('animate');
                        setTimeout(() => bell.classList.add('animate'), 300);
                    }
                }
                notificationStore.add({ type, message, timestamp: timestampCurrent });
            });
        });
    }

    /**
     * Helper function that displays the title of the message as a toast notification and
     * a full message in terminal with a proper title.
     *
     * @param {string} type Type of the toast notification
     * @param {string} title Title of the message used both for toast and terminal notification.
     * Preferably without any punctuation marks at the end
     * @param {Array[string | Error] | string | Error | undefined}
     * messages messages that are displayed in the terminal
     * @param {string | null} timestamp timestamp that is displayed alongside messages
     * @param {boolean} disableToast flag to disable the toast notification associated with the log
     */
    static terminalLog(type, title, messages = undefined, timestamp = null, disableToast = false) {
        function flatten(arr) {
            return arr.reduce((flat, toFlatten) =>
                flat.concat(Array.isArray(toFlatten) ? flatten(toFlatten) : toFlatten), []);
        }
        if (!disableToast) {
            NotificationHandler.showToast(type, title, timestamp);
        }
        let timestampCurrent = timestamp ?? `[${NotificationHandler.#currentTimestamp()}]`;
        if (timestampCurrent) {
            timestampCurrent += ' ';
        }
        let messagesArray;
        if (messages === undefined) {
            messagesArray = [title];
        } else if (!Array.isArray(messages)) {
            messagesArray = [messages];
        } else {
            messagesArray = messages;
        }
        const isDev = process.env.NODE_ENV === 'development';
        if (isDev && type === 'error' && !messagesArray.some((m) => (m instanceof Error))) {
            // If errors weren't passed to the terminalLog create one
            messagesArray[0] = new Error(messagesArray[0]);
            // and remove first entry (with the terminalLog function) from the stack
            messagesArray[0].stack = messagesArray[0].stack.split('\n').slice(1).join('\n');
        }
        messagesArray = flatten(messagesArray);
        if (messagesArray.length > 0) {
            messagesArray.forEach((mess) => {
                let description = mess;
                if (isDev) {
                    if (mess instanceof CombinedError) {
                        mess.errors.forEach((e) => console.error(e));
                    } else if (mess instanceof Error) {
                        console.error(mess);
                    }
                }
                if (mess instanceof Error) {
                    // A CombinedError renders its full traceback (summary plus every
                    // combined error's stack) so no traceback information is lost.
                    description = mess instanceof CombinedError ?
                        mess.fullMessage : mess.message;
                    // Prevent from repeating the message
                    if (description === title) description = undefined;
                }
                terminalStore.addParsed(timestampCurrent + title, description);
            });
        }
    }
}
