/* Temporary bound-script experiment. Excluded from the reporting build. */
function slideProbeAccess_() {
  const context = ddCenterAccess_();
  if (context.mode !== 'SIMULATION') throw new Error('Switch to SIMULATION before testing.');
  return context.operator;
}

function slideProbePrivate_(id, operator) {
  const file = DriveApp.getFileById(id);
  if (file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE ||
      file.getOwner()?.getEmail().toLowerCase() !== operator ||
      file.getViewers().length || file.getEditors().some(user => user.getEmail().toLowerCase() !== operator)) {
    throw new Error('A test deck is not owner-only. Stop and inspect its access.');
  }
}

function setupSlidesProbe() {
  const operator = slideProbeAccess_();
  const props = PropertiesService.getUserProperties();
  for (const label of ['A', 'B']) {
    const key = 'RC_PRIVATE_PROBE_' + label;
    const existing = props.getProperty(key);
    if (existing) { slideProbePrivate_(existing, operator); continue; }
    const deck = SlidesApp.create('RC synthetic preview ' + label);
    slideProbePrivate_(deck.getId(), operator);
    const first = deck.getSlides()[0];
    for (let i = 1; i <= 8; i++) {
      const page = i === 1 ? first : deck.appendSlide(SlidesApp.PredefinedLayout.BLANK);
      if (i === 1) page.getPageElements().forEach(element => element.remove());
      page.getBackground().setSolidFill(label === 'A' ? '#173252' : '#752540');
      page.insertTextBox('Synthetic ' + label + '   /   ' + i + ' of 8', 44, 48, 615, 65)
        .getText().getTextStyle().setFontSize(32).setForegroundColor('#ffffff');
      for (let j = 0; j < 5; j++) {
        const bar = page.insertShape(SlidesApp.ShapeType.RECTANGLE, 48, 145 + 39*j, 110 + ((i*51 + j*97)%460), 18);
        bar.getFill().setSolidFill('#dce8ff');
        bar.getBorder().setTransparent();
      }
    }
    deck.saveAndClose();
    slideProbePrivate_(deck.getId(), operator);
    props.setProperty(key, deck.getId());
  }
}

function forgetSlidesProbe() {
  slideProbeAccess_();
  const props = PropertiesService.getUserProperties();
  for (const label of ['A','B']) props.deleteProperty('RC_PRIVATE_PROBE_' + label);
}

function openSlidesProbe() {
  const output = slidesProbePage_().setWidth(990).setHeight(670);
  SpreadsheetApp.getUi().showModelessDialog(output, 'Private Slides test');
}

function slidesProbePage_() {
  const operator = slideProbeAccess_();
  const props = PropertiesService.getUserProperties();
  const ids = ['A','B'].map(label => {
    const id = props.getProperty('RC_PRIVATE_PROBE_' + label);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Run setupSlidesProbe first.');
    slideProbePrivate_(id, operator);
    return id;
  });
  const view = HtmlService.createTemplateFromFile('SlidesProbeView');
  view.deckA = ids[0];
  view.deckB = ids[1];
  return view.evaluate().setTitle('Private Slides test').addMetaTag('viewport','width=device-width, initial-scale=1');
}
