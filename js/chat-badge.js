/* ============================================
   Havën Schedule — Chat Badge (lightweight)
   Global unread count badge for sidebar nav
   ============================================

   This file is loaded BEFORE friends.js and chat.js on every page. Both of
   those declare their own top-level `updateUnreadBadge` and
   `subscribeToConversations`, which used to silently overwrite this file's
   versions — so initChatBadge() ended up calling friends.js's
   subscribeToConversations, which never set _badgePrevUnreadTotal, and the
   sidebar badge never updated at all. Everything here is therefore closure-
   scoped: no global function name can shadow it, and only `initChatBadge` is
   exported. */

var ChatBadge = (function() {
  var _unsub = null;
  var _prevTotal = 0;

  function getUnreadCount(conversation) {
    var activeId = getActiveUserId();
    if (!activeId || !conversation || !conversation.data.unreadCount) return 0;
    return conversation.data.unreadCount[activeId] || 0;
  }

  function getTotalUnreadCount(convs) {
    var total = 0;
    for (var i = 0; i < convs.length; i++) total += getUnreadCount(convs[i]);
    return total;
  }

  function updateUnreadBadge() {
    var total = _prevTotal;
    var badge = document.getElementById('chatUnreadBadge');
    if (badge) {
      if (total > 0) {
        badge.textContent = total > 99 ? '99+' : total;
        badge.style.display = 'flex';
      } else {
        badge.style.display = 'none';
      }
    }

    var baseTitle = document.title.replace(/^\(\d+\)\s*/, '');
    /* Restore the base title at zero as well — otherwise a read thread left
       a stale "(3)" prefix on the tab forever. */
    document.title = total > 0 ? '(' + total + ') ' + baseTitle : baseTitle;
  }

  function subscribe() {
    var activeId = getActiveUserId();
    if (!activeId) return;

    if (_unsub) { _unsub(); _unsub = null; }

    var sb = getSupabaseDb();
    if (!sb) return;

    function load() {
      sb.from('conversations').select('*').contains('participants', [activeId]).then(function(res) {
        if (res.error) {
          console.warn('[chat-badge] subscription error:', res.error);
          return;
        }
        var convs = (res.data || []).map(function(r) {
          return { id: r.id, data: { unreadCount: r.unread_count || {} } };
        });
        _prevTotal = getTotalUnreadCount(convs);
        updateUnreadBadge();
      });
    }

    load();
    _unsub = sbWatch('conversations', load);
  }

  function init() {
    if (!getActiveUserId()) return;
    setTimeout(subscribe, 100);
    window.addEventListener('beforeunload', function() {
      if (_unsub) { _unsub(); _unsub = null; }
    });
  }

  /* Exported for the chat panel, which keeps its own copy of the unread total
     and used to recompute the badge itself. Delegating keeps one owner. */
  window.updateUnreadBadge = function() { updateUnreadBadge(); };
  window.chatBadgeRefresh = function() { subscribe(); };
  window.initChatBadge = init;

  return { updateUnreadBadge: updateUnreadBadge, subscribe: subscribe, init: init };
})();
