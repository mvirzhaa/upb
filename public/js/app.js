(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // menu utama (mobile) + submenu
  var toggle = $('.nav-toggle'), nav = $('#mainnav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  $$('.sub-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      var li = b.closest('li'); var open = li.classList.toggle('open');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  // sidebar dashboard (mobile)
  var st = $('.side-toggle');
  if (st) st.addEventListener('click', function () { $('.side .menu').classList.toggle('open'); });

  // konfirmasi sebelum aksi berbahaya
  $$('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { if (!window.confirm(f.getAttribute('data-confirm'))) e.preventDefault(); });
  });

  // kirim otomatis saat pilihan filter berubah
  $$('select[data-autosubmit]').forEach(function (s) {
    s.addEventListener('change', function () { s.form.submit(); });
  });

  // FAQ: saring di sisi klien
  var faqInput = $('#faq-filter');
  if (faqInput) {
    faqInput.addEventListener('input', function () {
      var q = faqInput.value.toLowerCase();
      $$('details.acc[data-faq]').forEach(function (d) { d.style.display = d.textContent.toLowerCase().indexOf(q) > -1 ? '' : 'none'; });
    });
  }

  // validasi sederhana: cegah kirim ganda
  $$('form[data-once]').forEach(function (f) {
    f.addEventListener('submit', function () {
      var b = f.querySelector('button[type=submit]'); if (b) { setTimeout(function () { b.disabled = true; }, 0); }
    });
  });

  // Kuis: tandai pilihan terjawab
  var quiz = $('form.quiz');
  if (quiz) {
    quiz.addEventListener('submit', function (e) {
      var total = $$('.quiz-q', quiz).length;
      var answered = $$('.quiz-q', quiz).filter(function (q) { return q.querySelector('input[type=radio]:checked'); }).length;
      if (answered < total && !window.confirm('Masih ada ' + (total - answered) + ' soal belum dijawab. Kirim sekarang?')) e.preventDefault();
    });
  }
})();

// instruktur: tandai semua hadir & pilih rubrik
(function () {
  var btn = document.querySelector('[data-allhadir]');
  if (btn) btn.addEventListener('click', function () {
    document.querySelectorAll('select[name^="status_"]').forEach(function (s) { s.value = 'hadir'; });
  });
  var rs = document.querySelector('select[data-rubric]');
  if (rs) {
    var apply = function () {
      document.querySelectorAll('.rubric-fields').forEach(function (box) {
        var on = box.getAttribute('data-rubric-id') === rs.value;
        box.hidden = !on;
        box.querySelectorAll('input').forEach(function (i) { i.disabled = !on; });
      });
    };
    rs.addEventListener('change', apply); apply();
  }
})();
