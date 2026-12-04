/* ==========================================================================
   75 — Partner sign-in
   Shown only when the server cannot name the viewer and the deployment is live:
   accounts outside the owner's Workspace domain, or a partner whose token has
   expired. Everything here is a request; the server decides who may sign in.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const UI = window.SCCC.UI;
  const Views = window.SCCC.Views;
  const T = window.SCCC.T;

  function notice(signIn) {
    if (signIn.error) {
      return '<div class="note note--warn" style="margin-bottom:14px"><div class="note__title">' +
        C.icon('alertCircle', 13) + ' ' + U.escapeHtml(signIn.error) + '</div></div>';
    }
    if (signIn.notice) {
      return '<div class="note note--info" style="margin-bottom:14px"><div class="note__title">' +
        C.icon('info', 13) + ' ' + U.escapeHtml(signIn.notice) + '</div></div>';
    }
    return '';
  }

  function actions(buttons) {
    return '<div class="row row--wrap" style="gap:10px;margin-top:16px">' + buttons.join('') + '</div>';
  }

  function button(act, label, primary, busy) {
    const text = busy && primary ? T.t('Working…') : label;
    return '<button class="' + (primary ? 'btn btn--primary' : 'link-btn') + '" data-act="' + act + '" type="button"' +
      (busy ? ' disabled' : '') + '>' + text + '</button>';
  }

  function emailStep(signIn) {
    return UI.field({
      id: 'signin-email', name: 'email', label: T.t('Institutional email'), type: 'email',
      value: signIn.email || '', placeholder: 'name@university.edu.tr', disabled: signIn.busy, full: true
    }) +
      actions([
        button('signin-start', T.t('Email me a code'), true, signIn.busy),
        button('signin-invite', T.t('I have an invitation code'), false, signIn.busy)
      ]);
  }

  function codeStep(signIn) {
    return UI.field({
      id: 'signin-code', name: 'code', label: T.t('Six-digit code from the email'), type: 'text',
      placeholder: '000000', disabled: signIn.busy, full: true
    }) +
      actions([
        button('signin-verify', T.t('Sign in'), true, signIn.busy),
        button('signin-email', T.t('Use a different address'), false, signIn.busy)
      ]) +
      '<p class="tiny faint" style="margin-top:14px">' +
        U.escapeHtml(T.t('Code sent to {email}. It expires in ten minutes and can be used once.', { email: signIn.email || '' })) + '</p>';
  }

  function inviteStep(signIn) {
    return UI.field({
      id: 'signin-invite-code', name: 'invite', label: T.t('Invitation code'), type: 'text',
      placeholder: 'ABCD-EFGH', disabled: signIn.busy, full: true
    }) +
      actions([
        button('signin-redeem', T.t('Use invitation'), true, signIn.busy),
        button('signin-email', T.t('Back to email sign-in'), false, signIn.busy)
      ]) +
      '<p class="tiny faint" style="margin-top:14px">PPS issues this code for one external partner account. It can be used once and expires after seven days.</p>';
  }

  Views.signIn = function (state) {
    const signIn = state.signIn || { step: 'email' };
    const body = signIn.step === 'code' ? codeStep(signIn) : (signIn.step === 'invite' ? inviteStep(signIn) : emailStep(signIn));

    return '<div class="page" style="max-width:560px;margin:0 auto">' +
      '<div class="card" style="padding:26px">' +
        '<span class="badge" style="background:var(--surface-3);color:var(--text-2);margin-bottom:12px">' +
          C.icon('shield', 13) + ' ' + U.escapeHtml(T.t('Partner access')) + '</span>' +
        '<h1 style="font-size:20px;margin:0 0 6px">' + U.escapeHtml(T.t('Sign in to the command centre')) + '</h1>' +
        '<p class="tiny muted" style="margin:0 0 18px">' + U.escapeHtml(T.t('Staff whose Google account the deployment recognises are signed in automatically. Everyone else confirms the address PPS registered for them.')) + '</p>' +
        notice(signIn) +
        body +
        '<p class="tiny faint" style="margin-top:20px">' + U.escapeHtml(T.t('Access is limited to the collaborations and activities PPS has shared with your agency.')) + '</p>' +
      '</div>' +
    '</div>';
  };

  window.SCCC.Views = Views;
})();
