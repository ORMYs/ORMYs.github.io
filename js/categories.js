(function () {
  'use strict';

  document.querySelectorAll('.custom-category-page .category-tree-list-child').forEach((children, index) => {
    const link = children.parentElement.querySelector(':scope > .category-tree-list-link');
    const toggle = document.createElement('button');

    children.id = 'category-children-' + (index + 1);
    children.hidden = true;
    toggle.type = 'button';
    toggle.className = 'category-tree-toggle';
    toggle.setAttribute('aria-label', link.textContent + ' 子分类');
    toggle.setAttribute('aria-controls', children.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const expanded = children.hidden;
      children.hidden = !expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
    });

    link.before(toggle);
  });
})();
