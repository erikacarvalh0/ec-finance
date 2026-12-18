# Accessibility checklist

The goal is WCAG 2.2 AA. The automated checks find only part of the problems, so go through this list by hand before a release that changes a form, a dialog, a list or a chart.

## What the tests already check

| Spec                                                                  | Checks                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [accessibility](../e2e/accessibility.spec.ts)                         | axe (WCAG A and AA) on every page and the main dialogs; page titles, heading order, named tables  |
| [keyboard](../e2e/keyboard.spec.ts)                                   | the skip link, visible focus on every stop, focus after saving, closing and archiving             |
| [announcements and motion](../e2e/announcements-motion.spec.ts)       | results are announced; reduced motion                                                             |
| [reflow](../e2e/reflow.spec.ts)                                       | every page at 320px (400% zoom) and with wider text spacing                                       |
| [responsive](../e2e/responsive.spec.ts)                               | every page and dialog on a phone, a tablet and a laptop; size of text and buttons                 |

## By hand

Go through the main flow twice: once with the keyboard only, and once with VoiceOver (macOS: Cmd+F5, then Ctrl+Option+arrows; iPhone: Settings > Accessibility > VoiceOver).

**On every screen**

- [ ] Tab follows the reading order, and you always see where you are.
- [ ] Enter and Space activate buttons. Escape closes menus and dialogs, and focus goes back to where it was.
- [ ] VoiceOver says the name, the role and the state of each control.

**Main flow**

- [ ] **Sign in:** the Google button is reached and named. The new page's title is read.
- [ ] **Add an income:** the dialog's title is read when it opens. Each field says its name and whether it is required. An empty "Descrição" reads "Campo obrigatório". Saving reads "Entrada registrada com sucesso."
- [ ] **Add an expense:** the same. The lists (Tipo, Categoria, Forma de pagamento) and the calendar work with the arrow keys.
- [ ] **Import an invoice:** the file can be chosen with the keyboard. The preview table reads its headers, and each row's checkbox says which purchase it selects. The result is announced.
- [ ] **Pay the invoice:** "Registrar pagamento" opens, saves and announces the result.
- [ ] **Visão geral:** each card's name is read with its value. Charts say what they show, and their numbers can be read as text.

**Settings of the system**

- [ ] Reduced motion on: dialogs appear at once.
- [ ] Browser zoom at 200%: nothing is cut off, and the menu still opens.
- [ ] On an iPhone, the on-screen keyboard does not hide the field being typed in.

Write down what fails in an issue labelled `accessibility`, with the screen, the steps and what VoiceOver said.
